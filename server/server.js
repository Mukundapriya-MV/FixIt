// =====================================================================
// FixIt backend: setup, middleware and all API routes in ONE file.
// =====================================================================
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const User = require('./models/User');
const Complaint = require('./models/Complaint');
const Maintenance = require('./models/Maintenance');

const app = express();
app.use(cors());
app.use(express.json());

// ---------- Constants ----------
const CATEGORIES = ['Water Leakage', 'Electrical', 'Lift Maintenance', 'Parking', 'Cleaning', 'Security', 'Other'];

// Which status the manager may move to from the current status.
const NEXT_STATUS = {
  'Pending': ['Under Review'],
  'Under Review': ['Work Arranged'],
  'Work Arranged': ['Work In Progress'],
  'Work In Progress': ['Completed'],
  'Completed': [],
  'Reopened': ['Under Review', 'Work Arranged', 'Work In Progress', 'Completed'],
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^\d{10}$/;

// ---------- Image uploads (Multer) ----------
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
app.use('/uploads', express.static(uploadDir));

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) =>
      cb(null, Date.now() + '-' + Math.round(Math.random() * 1e6) + path.extname(file.originalname).toLowerCase()),
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const okType = ['image/jpeg', 'image/png'].includes(file.mimetype);
    const okExt = ['.jpg', '.jpeg', '.png'].includes(path.extname(file.originalname).toLowerCase());
    if (okType && okExt) cb(null, true);
    else cb(new Error('Only JPG, JPEG and PNG images are allowed'));
  },
});

// Wraps multer so upload problems become a normal 400 JSON error.
function handleUpload(fieldName) {
  const run = upload.single(fieldName);
  return (req, res, next) =>
    run(req, res, (err) => {
      if (!err) return next();
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller' : err.message;
      res.status(400).json({ message: 'Validation failed', errors: { [fieldName]: msg } });
    });
}

// Delete an uploaded file (used when validation fails after upload).
function removeFile(file) {
  if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
}

// ---------- Auth middleware ----------
// Reads the JWT from the "Authorization: Bearer <token>" header.
async function auth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Please log in first' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return res.status(401).json({ message: 'User no longer exists' });
    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Session expired. Please log in again' });
  }
}

// Role checks. These run on the server, so hiding buttons in React is not the only protection.
const managerOnly = (req, res, next) =>
  req.user.role === 'manager' ? next() : res.status(403).json({ message: 'Only the manager can do this' });
const residentOnly = (req, res, next) =>
  req.user.role === 'resident' ? next() : res.status(403).json({ message: 'Only residents can do this' });

// ---------- Small helpers ----------
const sendErrors = (res, errors) => res.status(400).json({ message: 'Please fix the highlighted fields', errors });

function publicUser(u) {
  return { id: u._id, name: u.name, email: u.email, phone: u.phone, role: u.role, block: u.block, flatNumber: u.flatNumber };
}

// Keeps Complaint.maintenanceAmount equal to the total of its linked maintenance records.
async function syncComplaintAmount(complaintId) {
  if (!complaintId) return;
  const records = await Maintenance.find({ complaintId });
  const total = records.reduce((sum, r) => sum + r.amount, 0);
  await Complaint.findByIdAndUpdate(complaintId, { maintenanceAmount: records.length ? total : undefined });
}

// =====================================================================
// AUTH ROUTES
// =====================================================================

// Resident registration (public). Role is always "resident" here.
app.post('/api/auth/register', async (req, res) => {
  const { name, email, phone, block, flatNumber, password, confirmPassword } = req.body;
  const errors = {};
  if (!name || !name.trim()) errors.name = 'Full name is required';
  if (!email || !email.trim()) errors.email = 'Email is required';
  else if (!emailRegex.test(email.trim())) errors.email = 'Enter a valid email address';
  if (!phone || !phone.trim()) errors.phone = 'Phone number is required';
  else if (!phoneRegex.test(phone.trim())) errors.phone = 'Phone number must be exactly 10 digits';
  if (!block || !block.trim()) errors.block = 'Apartment block is required';
  if (!flatNumber || !flatNumber.trim()) errors.flatNumber = 'Flat number is required';
  if (!password) errors.password = 'Password is required';
  else if (password.length < 8) errors.password = 'Password must be at least 8 characters';
  if (!confirmPassword) errors.confirmPassword = 'Please confirm your password';
  else if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match';
  if (Object.keys(errors).length) return sendErrors(res, errors);

  const exists = await User.findOne({ email: email.trim().toLowerCase() });
  if (exists) return sendErrors(res, { email: 'This email is already registered' });

  const hashed = await bcrypt.hash(password, 10);
  await User.create({
    name: name.trim(), email: email.trim(), phone: phone.trim(),
    block: block.trim(), flatNumber: flatNumber.trim(), password: hashed, role: 'resident',
  });
  res.status(201).json({ message: 'Registration successful. Please log in.' });
});

// Login for both resident and manager.
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const errors = {};
  if (!email || !email.trim()) errors.email = 'Email is required';
  else if (!emailRegex.test(email.trim())) errors.email = 'Enter a valid email address';
  if (!password) errors.password = 'Password is required';
  if (Object.keys(errors).length) return sendErrors(res, errors);

  const user = await User.findOne({ email: email.trim().toLowerCase() });
  const ok = user && (await bcrypt.compare(password, user.password));
  if (!ok) return res.status(401).json({ message: 'Invalid email or password' });

  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
  res.json({ token, user: publicUser(user) });
});

// Returns the logged-in user (used to restore a session after page refresh).
app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

// =====================================================================
// COMPLAINT ROUTES
// =====================================================================

// Dashboard numbers. Resident sees only their own; manager sees all.
app.get('/api/stats', auth, async (req, res) => {
  const filter = req.user.role === 'resident' ? { residentId: req.user._id } : {};
  const list = await Complaint.find(filter).select('status');
  const count = (s) => list.filter((c) => c.status === s).length;
  res.json({
    total: list.length,
    pending: count('Pending'),
    underReview: count('Under Review'),
    workArranged: count('Work Arranged'),
    workInProgress: count('Work In Progress'),
    completed: count('Completed'),
    reopened: count('Reopened'),
    // For the resident dashboard: everything the manager is still working on.
    inProgress: count('Under Review') + count('Work Arranged') + count('Work In Progress') + count('Reopened'),
  });
});

// List complaints (resident: own only, manager: all). Manager can filter by category and status.
app.get('/api/complaints', auth, async (req, res) => {
  const filter = {};
  if (req.user.role === 'resident') filter.residentId = req.user._id;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.status) filter.status = req.query.status;
  const complaints = await Complaint.find(filter)
    .populate('residentId', 'name block flatNumber phone')
    .sort({ createdAt: -1 });
  res.json(complaints);
});

// Resident submits a complaint (optional image field name: problemImage).
app.post('/api/complaints', auth, residentOnly, handleUpload('problemImage'), async (req, res) => {
  const { title, category, description } = req.body;
  const errors = {};
  if (!title || !title.trim()) errors.title = 'Title is required';
  if (!category) errors.category = 'Category is required';
  else if (!CATEGORIES.includes(category)) errors.category = 'Choose a valid category';
  if (!description || description.trim().length < 10) errors.description = 'Description must be at least 10 characters';
  if (Object.keys(errors).length) {
    removeFile(req.file);
    return sendErrors(res, errors);
  }

  const count = await Complaint.countDocuments();
  const complaint = await Complaint.create({
    complaintId: 'FIX-' + String(count + 1).padStart(4, '0'),
    residentId: req.user._id,
    title: title.trim(),
    category,
    description: description.trim(),
    problemImage: req.file ? req.file.filename : '',
  });
  res.status(201).json(complaint);
});

// One complaint with its details. Residents can only open their own.
app.get('/api/complaints/:id', auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Complaint not found' });
  const complaint = await Complaint.findById(req.params.id).populate('residentId', 'name email phone block flatNumber');
  if (!complaint) return res.status(404).json({ message: 'Complaint not found' });
  if (req.user.role === 'resident' && !complaint.residentId._id.equals(req.user._id))
    return res.status(403).json({ message: 'You can only view your own complaints' });

  const expenses = await Maintenance.find({ complaintId: complaint._id }).sort({ date: -1 });
  res.json({ complaint, expenses, nextStatuses: NEXT_STATUS[complaint.status] });
});

// Manager updates status / repair notes / completion photo.
app.put('/api/complaints/:id', auth, managerOnly, handleUpload('completionImage'), async (req, res) => {
  const fail = (errors) => { removeFile(req.file); return sendErrors(res, errors); };
  if (!mongoose.isValidObjectId(req.params.id)) { removeFile(req.file); return res.status(404).json({ message: 'Complaint not found' }); }
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) { removeFile(req.file); return res.status(404).json({ message: 'Complaint not found' }); }
  if (complaint.status === 'Completed' && complaint.residentVerification.status === 'Resolved')
    return fail({ status: 'This complaint is closed and cannot be changed' });

  const { status, repairNotes } = req.body;
  const errors = {};
  const newStatus = status || complaint.status;
  if (newStatus !== complaint.status && !NEXT_STATUS[complaint.status].includes(newStatus))
    errors.status = `Cannot change status from "${complaint.status}" to "${newStatus}"`;
  const notes = repairNotes !== undefined ? repairNotes.trim() : complaint.repairNotes;
  if (newStatus === 'Completed' && !notes) errors.repairNotes = 'Add repair notes before marking the work as completed';
  if (Object.keys(errors).length) return fail(errors);

  complaint.repairNotes = notes;
  if (req.file) {
    if (complaint.completionImage) removeFile({ path: path.join(uploadDir, complaint.completionImage) });
    complaint.completionImage = req.file.filename;
  }
  if (newStatus !== complaint.status) {
    complaint.status = newStatus;
    // A new "Completed" means the resident must verify again.
    if (newStatus === 'Completed') complaint.residentVerification = { status: 'Not Verified', comment: '' };
  }
  await complaint.save();
  res.json(complaint);
});

// Resident verifies a completed complaint: Resolved (closed) or Not Resolved (reopened).
app.put('/api/complaints/:id/verify', auth, residentOnly, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Complaint not found' });
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint || !complaint.residentId.equals(req.user._id))
    return res.status(404).json({ message: 'Complaint not found' });
  if (complaint.status !== 'Completed' || complaint.residentVerification.status !== 'Not Verified')
    return res.status(400).json({ message: 'This complaint is not waiting for your verification' });

  const { result, comment } = req.body;
  if (!['Resolved', 'Not Resolved'].includes(result))
    return sendErrors(res, { result: 'Select Resolved or Not Resolved' });

  complaint.residentVerification = { status: result, comment: (comment || '').trim(), verifiedAt: new Date() };
  if (result === 'Not Resolved') complaint.status = 'Reopened';
  await complaint.save();
  res.json(complaint);
});

// =====================================================================
// MAINTENANCE ROUTES (everyone logged in can READ, only manager can write)
// =====================================================================

function validateMaintenance(body) {
  const errors = {};
  const { title, category, date, amount, complaintId } = body;
  if (!title || !title.trim()) errors.title = 'Maintenance title is required';
  if (!category) errors.category = 'Category is required';
  else if (!CATEGORIES.includes(category)) errors.category = 'Choose a valid category';
  if (!date || isNaN(new Date(date).getTime())) errors.date = 'Date is required';
  if (amount === undefined || amount === '' || isNaN(Number(amount)) || Number(amount) <= 0)
    errors.amount = 'Amount must be a positive number';
  if (complaintId && !mongoose.isValidObjectId(complaintId)) errors.complaintId = 'Choose a valid complaint';
  return errors;
}

app.get('/api/maintenance', auth, async (req, res) => {
  const records = await Maintenance.find().populate('complaintId', 'complaintId title').sort({ date: -1 });
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const total = records.reduce((sum, r) => sum + r.amount, 0);
  const thisMonth = records
    .filter((r) => r.date >= monthStart && r.date < nextMonth)
    .reduce((sum, r) => sum + r.amount, 0);
  res.json({ records, total, thisMonth });
});

app.post('/api/maintenance', auth, managerOnly, async (req, res) => {
  const errors = validateMaintenance(req.body);
  if (Object.keys(errors).length) return sendErrors(res, errors);
  const { title, category, description, date, amount, complaintId } = req.body;
  if (complaintId && !(await Complaint.exists({ _id: complaintId }))) return sendErrors(res, { complaintId: 'Complaint not found' });
  const record = await Maintenance.create({
    title: title.trim(), category, description: (description || '').trim(),
    date, amount: Number(amount), complaintId: complaintId || undefined,
  });
  await syncComplaintAmount(record.complaintId);
  res.status(201).json(record);
});

app.put('/api/maintenance/:id', auth, managerOnly, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Record not found' });
  const record = await Maintenance.findById(req.params.id);
  if (!record) return res.status(404).json({ message: 'Record not found' });
  const errors = validateMaintenance(req.body);
  if (Object.keys(errors).length) return sendErrors(res, errors);
  const { title, category, description, date, amount, complaintId } = req.body;
  if (complaintId && !(await Complaint.exists({ _id: complaintId }))) return sendErrors(res, { complaintId: 'Complaint not found' });

  const oldComplaint = record.complaintId;
  record.title = title.trim();
  record.category = category;
  record.description = (description || '').trim();
  record.date = date;
  record.amount = Number(amount);
  record.complaintId = complaintId || undefined;
  await record.save();
  await syncComplaintAmount(oldComplaint);
  await syncComplaintAmount(record.complaintId);
  res.json(record);
});

// Note: there is intentionally NO delete route for maintenance records.

// ---------- Unknown API routes ----------
app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found' }));

// In production, Express also serves the built Vite app from this service.
const clientBuildDir = path.join(__dirname, '..', 'client', 'dist');
const clientIndex = path.join(clientBuildDir, 'index.html');
app.use(express.static(clientBuildDir));
app.use((req, res, next) => {
  if (req.method !== 'GET' || !req.accepts('html') || !fs.existsSync(clientIndex)) return next();
  res.sendFile(clientIndex, (err) => {
    if (err) next(err);
  });
});

// ---------- Error handler (catches any unexpected error so the server does not crash) ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server' });
});

// ---------- Start: connect to MongoDB, create manager, listen ----------
async function createManagerIfMissing() {
  const { MANAGER_NAME, MANAGER_EMAIL, MANAGER_PASSWORD } = process.env;
  if (!MANAGER_EMAIL || !MANAGER_PASSWORD) return console.log('No MANAGER_EMAIL / MANAGER_PASSWORD in .env, skipping manager creation');
  if (MANAGER_PASSWORD.length < 8) return console.log('MANAGER_PASSWORD must be at least 8 characters');
  if (await User.findOne({ role: 'manager' })) return;
  await User.create({
    name: MANAGER_NAME || 'Apartment Manager',
    email: MANAGER_EMAIL,
    phone: '0000000000',
    password: await bcrypt.hash(MANAGER_PASSWORD, 10),
    role: 'manager',
  });
  console.log('Manager account created for ' + MANAGER_EMAIL);
}

async function start() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    console.error('Missing MONGO_URI or JWT_SECRET. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log('MongoDB connected');
  await createManagerIfMissing();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log('FixIt server running on http://localhost:' + port));
}
start().catch((err) => { console.error(err); process.exit(1); });
