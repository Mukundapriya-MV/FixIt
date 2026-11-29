// =====================================================================
// FixIt frontend. All pages live in this one file, in this order:
//   1. Helpers      2. Small reusable pieces     3. Public pages (Home, Register, Login)
//   4. Resident pages    5. Manager pages    6. Shared pages (Details, Expenses)
//   7. App (routes + login state)
// =====================================================================
import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, Link, NavLink, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';

// ---------------------------------------------------------------------
// 1. HELPERS
// ---------------------------------------------------------------------
const CATEGORIES = ['Water Leakage', 'Electrical', 'Lift Maintenance', 'Parking', 'Cleaning', 'Security', 'Other'];
const STATUSES = ['Pending', 'Under Review', 'Work Arranged', 'Work In Progress', 'Completed', 'Reopened'];
const STEPS = ['Pending', 'Under Review', 'Work Arranged', 'Work In Progress', 'Completed'];

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^\d{10}$/;

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const showDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

// One function for every call to the backend. It adds the login token automatically.
async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = localStorage.getItem('fixit_token');
  if (token) headers.Authorization = 'Bearer ' + token;
  let payload;
  if (form) payload = form; // FormData (used when uploading images)
  else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch('/api' + path, { method, headers, body: payload });
  } catch {
    throw { message: 'Cannot reach the server. Is it running?', errors: {} };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Token expired or invalid: clear the session and go to login.
    if (res.status === 401 && token && !path.startsWith('/auth/login')) {
      localStorage.removeItem('fixit_token');
      localStorage.removeItem('fixit_user');
      window.location.href = '/login';
    }
    throw { message: data.message || 'Something went wrong', errors: data.errors || {} };
  }
  return data;
}

// Puts a server error either next to the fields (errors) or in a top alert (message).
function showError(err, setErrors, setAlert) {
  const errors = err.errors || {};
  setErrors(errors);
  setAlert(Object.keys(errors).length ? '' : err.message);
}

// Checks an optional image file in the browser (the server checks it again).
function checkImage(file) {
  if (!file) return '';
  if (!['image/jpeg', 'image/png'].includes(file.type)) return 'Only JPG, JPEG and PNG images are allowed';
  if (file.size > 5 * 1024 * 1024) return 'Image must be 5 MB or smaller';
  return '';
}

// ---------------------------------------------------------------------
// 2. SMALL REUSABLE PIECES
// ---------------------------------------------------------------------
function Field({ label, error, children }) {
  return (
    <div className={'field' + (error ? ' has-error' : '')}>
      <label>{label}</label>
      {children}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

function PasswordInput({ name, value, onChange }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-input">
      <input name={name} type={visible ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={name === 'confirmPassword' ? 'new-password' : undefined} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 7 9 7a15.7 15.7 0 01-3.1 3.8M6.2 6.2C3.9 7.7 3 12 3 12s3.5 7 9 7a9.9 9.9 0 004.1-.9" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z" /><circle cx="12" cy="12" r="3" /></svg>
        )}
      </button>
    </div>
  );
}

function Alert({ type = 'error', children }) {
  return children ? <div className={'alert alert-' + type}>{children}</div> : null;
}

function Badge({ complaint }) {
  const closed = complaint.status === 'Completed' && complaint.residentVerification?.status === 'Resolved';
  return (
    <>
      <span className={'badge s-' + complaint.status.replace(/\s/g, '-').toLowerCase()}>{complaint.status}</span>
      {closed && <span className="badge s-closed">Closed</span>}
    </>
  );
}

function StatCards({ items }) {
  return (
    <div className="cards">
      {items.map((i) => (
        <div className={'card stat ' + (i.cls || '')} key={i.label}>
          <div className="stat-number">{i.value}</div>
          <div className="stat-label">{i.label}</div>
        </div>
      ))}
    </div>
  );
}

// Table of complaints used by both dashboards. showResident is true for the manager.
function ComplaintTable({ complaints, showResident }) {
  if (!complaints.length) return <p className="empty">No complaints to show.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>ID</th><th>Title</th>{showResident && <th>Resident</th>}
            <th>Category</th><th>Status</th><th>Date</th><th></th>
          </tr>
        </thead>
        <tbody>
          {complaints.map((c) => (
            <tr key={c._id}>
              <td>{c.complaintId}</td>
              <td>{c.title}</td>
              {showResident && <td>{c.residentId?.name}<br /><small>Block {c.residentId?.block}, Flat {c.residentId?.flatNumber}</small></td>}
              <td>{c.category}</td>
              <td><Badge complaint={c} /></td>
              <td>{showDate(c.createdAt)}</td>
              <td><Link to={'/complaints/' + c._id}>{showResident ? 'Manage' : 'View'}</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Wraps logged-in pages. Managers get a sidebar. Also blocks wrong roles.
function Protected({ user, role, children }) {
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/dashboard" replace />;
  if (user.role === 'manager') {
    return (
      <div className="with-sidebar">
        <aside className="sidebar">
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/complaints" end>Manage complaints</NavLink>
          <NavLink to="/maintenance">Maintenance &amp; expenses</NavLink>
        </aside>
        <main className="content">{children}</main>
      </div>
    );
  }
  return <main className="container">{children}</main>;
}

// ---------------------------------------------------------------------
// 3. PUBLIC PAGES: Home, Register, Login
// ---------------------------------------------------------------------
function Home({ user }) {
  return (
    <main className="home-page">
      <section className="home-hero">
        <div className="home-hero-content">
          <p className="home-eyebrow">WELCOME TO IYAL APARTMENT</p>
          <h1>A better way to care for your community.</h1>
          <p>Report apartment issues, follow every update, and stay connected with your management team.</p>
          <div className="hero-buttons">
            {user ? (
              <Link className="btn" to="/dashboard">Go to dashboard</Link>
            ) : (
              <>
                <Link className="btn" to="/register">Create resident account</Link>
                <Link className="btn btn-glass" to="/login">Resident login</Link>
                <Link className="btn btn-glass" to="/login?role=manager">Manager login</Link>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', block: '', flatNumber: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = 'Full name is required';
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!emailRegex.test(form.email.trim())) e.email = 'Enter a valid email address';
    if (!form.phone.trim()) e.phone = 'Phone number is required';
    else if (!phoneRegex.test(form.phone.trim())) e.phone = 'Phone number must be exactly 10 digits';
    if (!form.block.trim()) e.block = 'Apartment block is required';
    if (!form.flatNumber.trim()) e.flatNumber = 'Flat number is required';
    if (!form.password) e.password = 'Password is required';
    else if (form.password.length < 8) e.password = 'Password must be at least 8 characters';
    if (!form.confirmPassword) e.confirmPassword = 'Please confirm your password';
    else if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match';
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setAlert('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api('/auth/register', { method: 'POST', body: form });
      navigate('/login', { state: { message: 'Registration successful. Please log in.' } });
    } catch (err) {
      showError(err, setErrors, setAlert);
    }
    setBusy(false);
  }

  return (
    <main className="container narrow">
      <h1>Resident registration</h1>
      <form className="card form" onSubmit={submit} noValidate>
        <Alert>{alert}</Alert>
        <Field label="Full name" error={errors.name}><input name="name" value={form.name} onChange={change} /></Field>
        <Field label="Email" error={errors.email}><input name="email" type="email" value={form.email} onChange={change} /></Field>
        <Field label="Phone number" error={errors.phone}><input name="phone" value={form.phone} onChange={change} placeholder="10 digits" /></Field>
        <div className="row">
          <Field label="Apartment block" error={errors.block}><input name="block" value={form.block} onChange={change} placeholder="e.g. A" /></Field>
          <Field label="Flat number" error={errors.flatNumber}><input name="flatNumber" value={form.flatNumber} onChange={change} placeholder="e.g. 101" /></Field>
        </div>
        <Field label="Password" error={errors.password}><PasswordInput name="password" value={form.password} onChange={change} /></Field>
        <Field label="Confirm password" error={errors.confirmPassword}><PasswordInput name="confirmPassword" value={form.confirmPassword} onChange={change} /></Field>
        <button className="btn" disabled={busy}>{busy ? 'Registering...' : 'Register'}</button>
        <p className="muted">Already registered? <Link to="/login">Login</Link></p>
      </form>
    </main>
  );
}

function Login({ onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const managerMode = new URLSearchParams(location.search).get('role') === 'manager';
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [busy, setBusy] = useState(false);
  const success = location.state?.message;

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(ev) {
    ev.preventDefault();
    const e = {};
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!emailRegex.test(form.email.trim())) e.email = 'Enter a valid email address';
    if (!form.password) e.password = 'Password is required';
    setErrors(e);
    setAlert('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const data = await api('/auth/login', { method: 'POST', body: form });
      if (managerMode && data.user.role !== 'manager') {
        setAlert('This account is not an apartment manager. Use resident login instead.');
        setBusy(false);
        return;
      }
      onLogin(data);
      navigate('/dashboard');
    } catch (err) {
      showError(err, setErrors, setAlert);
    }
    setBusy(false);
  }

  return (
    <main className="container narrow">
      <h1>{managerMode ? 'Manager login' : 'Resident login'}</h1>
      <form className="card form" onSubmit={submit} noValidate>
        <Alert type="success">{success}</Alert>
        <Alert>{alert}</Alert>
        {managerMode && <p className="muted">Use the manager account configured for this apartment.</p>}
        <Field label="Email" error={errors.email}><input name="email" type="email" value={form.email} onChange={change} /></Field>
        <Field label="Password" error={errors.password}><PasswordInput name="password" value={form.password} onChange={change} /></Field>
        <button className="btn" disabled={busy}>{busy ? 'Logging in...' : managerMode ? 'Manager login' : 'Login'}</button>
        {managerMode
          ? <p className="muted">For residents, <Link to="/login">use resident login</Link>.</p>
          : <p className="muted">New resident? <Link to="/register">Create an account</Link></p>}
      </form>
    </main>
  );
}

// ---------------------------------------------------------------------
// 4. RESIDENT PAGES: dashboard and complaint form
// ---------------------------------------------------------------------
function ResidentDashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [alert, setAlert] = useState('');

  useEffect(() => {
    Promise.all([api('/stats'), api('/complaints')])
      .then(([s, c]) => { setStats(s); setComplaints(c); })
      .catch((err) => setAlert(err.message));
  }, []);

  const waiting = complaints.filter((c) => c.status === 'Completed' && c.residentVerification.status === 'Not Verified');

  return (
    <>
      <div className="page-head">
        <h1>Welcome, {user.name}</h1>
        <Link className="btn" to="/complaints/new">Report a problem</Link>
      </div>
      <Alert>{alert}</Alert>
      {stats && (
        <StatCards items={[
          { label: 'Total complaints', value: stats.total },
          { label: 'Pending', value: stats.pending, cls: 'c-pending' },
          { label: 'In progress', value: stats.inProgress, cls: 'c-progress' },
          { label: 'Completed', value: stats.completed, cls: 'c-done' },
        ]} />
      )}
      {waiting.length > 0 && (
        <Alert type="info">{waiting.length} complaint(s) are completed and waiting for your verification. Open them and choose Resolved or Not Resolved.</Alert>
      )}
      <h2>My complaints</h2>
      <ComplaintTable complaints={complaints} />
    </>
  );
}

function NewComplaint() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', category: '', description: '' });
  const [image, setImage] = useState(null);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(ev) {
    ev.preventDefault();
    const e = {};
    if (!form.title.trim()) e.title = 'Title is required';
    if (!form.category) e.category = 'Category is required';
    if (form.description.trim().length < 10) e.description = 'Description must be at least 10 characters';
    const imgError = checkImage(image);
    if (imgError) e.problemImage = imgError;
    setErrors(e);
    setAlert('');
    if (Object.keys(e).length) return;

    // FormData is needed because we may send a file.
    const data = new FormData();
    Object.keys(form).forEach((key) => data.append(key, form[key]));
    if (image) data.append('problemImage', image);

    setBusy(true);
    try {
      const complaint = await api('/complaints', { method: 'POST', form: data });
      navigate('/complaints/' + complaint._id);
    } catch (err) {
      showError(err, setErrors, setAlert);
    }
    setBusy(false);
  }

  return (
    <div className="narrow">
      <h1>Report a problem</h1>
      <form className="card form" onSubmit={submit} noValidate>
        <Alert>{alert}</Alert>
        <Field label="Complaint title" error={errors.title}><input name="title" value={form.title} onChange={change} placeholder="e.g. Water leaking from ceiling" /></Field>
        <Field label="Category" error={errors.category}>
          <select name="category" value={form.category} onChange={change}>
            <option value="">Select a category</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Description" error={errors.description}><textarea name="description" rows="4" value={form.description} onChange={change} placeholder="Explain the problem (at least 10 characters)" /></Field>
        <Field label="Problem photo (optional, JPG or PNG, max 5 MB)" error={errors.problemImage}>
          <input type="file" accept=".jpg,.jpeg,.png" onChange={(e) => setImage(e.target.files[0] || null)} />
        </Field>
        <button className="btn" disabled={busy}>{busy ? 'Submitting...' : 'Submit complaint'}</button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------
// 5. MANAGER PAGES: dashboard and manage complaints
// ---------------------------------------------------------------------
function ManagerDashboard() {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [alert, setAlert] = useState('');

  useEffect(() => {
    Promise.all([api('/stats'), api('/complaints')])
      .then(([s, c]) => { setStats(s); setRecent(c.slice(0, 5)); })
      .catch((err) => setAlert(err.message));
  }, []);

  return (
    <>
      <h1>Manager dashboard</h1>
      <Alert>{alert}</Alert>
      {stats && (
        <StatCards items={[
          { label: 'Total complaints', value: stats.total },
          { label: 'Pending', value: stats.pending, cls: 'c-pending' },
          { label: 'Under review', value: stats.underReview, cls: 'c-progress' },
          { label: 'Work arranged', value: stats.workArranged, cls: 'c-progress' },
          { label: 'Work in progress', value: stats.workInProgress, cls: 'c-progress' },
          { label: 'Completed', value: stats.completed, cls: 'c-done' },
          { label: 'Reopened', value: stats.reopened, cls: 'c-reopened' },
        ]} />
      )}
      <div className="page-head">
        <h2>Latest complaints</h2>
        <Link to="/complaints">See all</Link>
      </div>
      <ComplaintTable complaints={recent} showResident />
    </>
  );
}

function ManageComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [alert, setAlert] = useState('');

  // Reload whenever a filter changes.
  useEffect(() => {
    const query = new URLSearchParams();
    if (category) query.set('category', category);
    if (status) query.set('status', status);
    api('/complaints?' + query.toString())
      .then(setComplaints)
      .catch((err) => setAlert(err.message));
  }, [category, status]);

  return (
    <>
      <h1>Manage complaints</h1>
      <Alert>{alert}</Alert>
      <div className="filters card">
        <Field label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <button className="btn btn-outline" onClick={() => { setCategory(''); setStatus(''); }}>Clear filters</button>
      </div>
      <ComplaintTable complaints={complaints} showResident />
    </>
  );
}

// ---------------------------------------------------------------------
// 6. SHARED PAGES: complaint details and maintenance expenses
// ---------------------------------------------------------------------
function ComplaintDetails({ user }) {
  const { id } = useParams();
  const isManager = user.role === 'manager';
  const [data, setData] = useState(null);
  const [alert, setAlert] = useState('');
  const [success, setSuccess] = useState('');
  const [errors, setErrors] = useState({});

  // manager update form
  const [status, setStatus] = useState('');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState(null);
  // resident verification form
  const [result, setResult] = useState('');
  const [comment, setComment] = useState('');

  function load() {
    api('/complaints/' + id)
      .then((d) => { setData(d); setStatus(d.complaint.status); setNotes(d.complaint.repairNotes); })
      .catch((err) => setAlert(err.message));
  }
  useEffect(load, [id]);

  async function saveUpdate(ev) {
    ev.preventDefault();
    setSuccess('');
    const imgError = checkImage(photo);
    if (imgError) return setErrors({ completionImage: imgError });
    const form = new FormData();
    form.append('status', status);
    form.append('repairNotes', notes);
    if (photo) form.append('completionImage', photo);
    try {
      await api('/complaints/' + id, { method: 'PUT', form });
      setErrors({}); setAlert(''); setPhoto(null); setSuccess('Complaint updated');
      ev.target.reset();
      load();
    } catch (err) {
      showError(err, setErrors, setAlert);
    }
  }

  async function verify(ev) {
    ev.preventDefault();
    setSuccess('');
    if (!result) return setErrors({ result: 'Select Resolved or Not Resolved' });
    try {
      await api('/complaints/' + id + '/verify', { method: 'PUT', body: { result, comment } });
      setErrors({}); setAlert('');
      setSuccess(result === 'Resolved' ? 'Thank you. The complaint is now closed.' : 'The complaint has been reopened for the manager.');
      load();
    } catch (err) {
      showError(err, setErrors, setAlert);
    }
  }

  if (!data) return <>{alert ? <Alert>{alert}</Alert> : <p>Loading...</p>}<Link to="/dashboard">Back</Link></>;

  const { complaint: c, expenses, nextStatuses } = data;
  const v = c.residentVerification;
  const closed = c.status === 'Completed' && v.status === 'Resolved';
  const stepIndex = STEPS.indexOf(c.status);

  return (
    <>
      <div className="page-head">
        <h1>{c.complaintId}: {c.title}</h1>
        <Link to={isManager ? '/complaints' : '/dashboard'}>Back to list</Link>
      </div>
      <Alert>{alert}</Alert>
      <Alert type="success">{success}</Alert>

      <div className="card">
        <p><Badge complaint={c} /></p>
        {c.status === 'Reopened'
          ? <p className="muted">Reopened: the resident reported that the problem is not resolved.</p>
          : (
            <ol className="steps">
              {STEPS.map((s, i) => <li key={s} className={i < stepIndex ? 'done' : i === stepIndex ? 'current' : ''}>{s}</li>)}
            </ol>
          )}
      </div>

      <div className="card details">
        <h3>Complaint details</h3>
        <dl>
          <dt>Category</dt><dd>{c.category}</dd>
          <dt>Submitted</dt><dd>{showDate(c.createdAt)}</dd>
          <dt>Last updated</dt><dd>{showDate(c.updatedAt)}</dd>
          {isManager && <><dt>Resident</dt><dd>{c.residentId.name}, Block {c.residentId.block} Flat {c.residentId.flatNumber}<br />{c.residentId.phone} | {c.residentId.email}</dd></>}
          <dt>Description</dt><dd>{c.description}</dd>
        </dl>
        {c.problemImage && <a href={'/uploads/' + c.problemImage} target="_blank" rel="noreferrer"><img className="photo" src={'/uploads/' + c.problemImage} alt="Problem" /></a>}
      </div>

      <div className="card details">
        <h3>Manager's repair notes</h3>
        <p>{c.repairNotes || <span className="muted">No notes yet.</span>}</p>
        {c.completionImage && (
          <>
            <p className="muted">Completion photo</p>
            <a href={'/uploads/' + c.completionImage} target="_blank" rel="noreferrer"><img className="photo" src={'/uploads/' + c.completionImage} alt="Completed work" /></a>
          </>
        )}
      </div>

      <div className="card">
        <h3>Maintenance expenses for this complaint (read-only)</h3>
        {expenses.length === 0 ? <p className="muted">No expense recorded yet.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Title</th><th>Date</th><th>Amount</th></tr></thead>
              <tbody>{expenses.map((e) => <tr key={e._id}><td>{e.title}</td><td>{showDate(e.date)}</td><td>{money(e.amount)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        {isManager && c.status === 'Completed' && <p><Link className="btn btn-small" to={'/maintenance?complaint=' + c._id}>Add maintenance expense</Link></p>}
      </div>

      {/* Resident: verify completed work */}
      {!isManager && c.status === 'Completed' && v.status === 'Not Verified' && (
        <form className="card form" onSubmit={verify}>
          <h3>Is the problem fixed?</h3>
          <Field label="Your answer" error={errors.result}>
            <label className="radio"><input type="radio" name="result" value="Resolved" checked={result === 'Resolved'} onChange={(e) => setResult(e.target.value)} /> Resolved</label>
            <label className="radio"><input type="radio" name="result" value="Not Resolved" checked={result === 'Not Resolved'} onChange={(e) => setResult(e.target.value)} /> Not Resolved (reopen)</label>
          </Field>
          <Field label="Comment (optional)"><textarea rows="3" value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
          <button className="btn">Submit verification</button>
        </form>
      )}
      {v.status !== 'Not Verified' && (
        <div className="card">
          <h3>Resident verification</h3>
          <p>{v.status} on {showDate(v.verifiedAt)}{v.comment ? ': ' + v.comment : ''}</p>
        </div>
      )}

      {/* Manager: update status and notes */}
      {isManager && !closed && (
        <form className="card form" onSubmit={saveUpdate} noValidate>
          <h3>Update this complaint</h3>
          <Field label="Status" error={errors.status}>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option>{c.status}</option>
              {nextStatuses.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Repair notes" error={errors.repairNotes}><textarea rows="4" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Plumber Kumar called, visit on Monday" /></Field>
          <Field label="Completion photo (optional, JPG or PNG, max 5 MB)" error={errors.completionImage}>
            <input type="file" accept=".jpg,.jpeg,.png" onChange={(e) => setPhoto(e.target.files[0] || null)} />
          </Field>
          <button className="btn">Save update</button>
        </form>
      )}
      {isManager && closed && <Alert type="info">This complaint is closed. The resident confirmed it is resolved.</Alert>}
    </>
  );
}

function Maintenance({ user }) {
  const isManager = user.role === 'manager';
  const [searchParams] = useSearchParams();
  const emptyForm = { title: '', category: '', description: '', date: new Date().toISOString().slice(0, 10), amount: '', complaintId: '' };
  const [data, setData] = useState({ records: [], total: 0, thisMonth: 0 });
  const [complaints, setComplaints] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [success, setSuccess] = useState('');

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const loadRecords = () => api('/maintenance').then(setData).catch((err) => setAlert(err.message));

  useEffect(() => {
    loadRecords();
    if (isManager) {
      api('/complaints').then((list) => {
        setComplaints(list);
        // Coming from a completed complaint ("Add maintenance expense" button): prefill the form.
        const linked = list.find((c) => c._id === searchParams.get('complaint'));
        if (linked) setForm((f) => ({ ...f, title: 'Repair: ' + linked.title, category: linked.category, complaintId: linked._id }));
      }).catch(() => {});
    }
  }, []);

  async function submit(ev) {
    ev.preventDefault();
    setSuccess('');
    const e = {};
    if (!form.title.trim()) e.title = 'Maintenance title is required';
    if (!form.category) e.category = 'Category is required';
    if (!form.date) e.date = 'Date is required';
    if (form.amount === '' || isNaN(Number(form.amount)) || Number(form.amount) <= 0) e.amount = 'Amount must be a positive number';
    setErrors(e);
    setAlert('');
    if (Object.keys(e).length) return;
    try {
      await api(editId ? '/maintenance/' + editId : '/maintenance', { method: editId ? 'PUT' : 'POST', body: form });
      setSuccess(editId ? 'Maintenance record updated' : 'Maintenance record added');
      setForm(emptyForm);
      setEditId(null);
      loadRecords();
    } catch (err) {
      showError(err, setErrors, setAlert);
    }
  }

  function startEdit(r) {
    setEditId(r._id);
    setErrors({});
    setSuccess('');
    setForm({
      title: r.title, category: r.category, description: r.description,
      date: r.date.slice(0, 10), amount: String(r.amount), complaintId: r.complaintId?._id || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <h1>Maintenance history &amp; expenses</h1>
      <Alert>{alert}</Alert>
      <Alert type="success">{success}</Alert>
      <div className="cards">
        <div className="card stat"><div className="stat-number">{money(data.total)}</div><div className="stat-label">Total expenditure</div></div>
        <div className="card stat"><div className="stat-number">{money(data.thisMonth)}</div><div className="stat-label">This month</div></div>
        <div className="card stat"><div className="stat-number">{data.records.length}</div><div className="stat-label">Records</div></div>
      </div>

      {isManager ? (
        <form className="card form" onSubmit={submit} noValidate>
          <h3>{editId ? 'Edit maintenance record' : 'Add maintenance record'}</h3>
          <Field label="Maintenance title" error={errors.title}><input name="title" value={form.title} onChange={change} /></Field>
          <div className="row">
            <Field label="Category" error={errors.category}>
              <select name="category" value={form.category} onChange={change}>
                <option value="">Select a category</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Date" error={errors.date}><input name="date" type="date" value={form.date} onChange={change} /></Field>
            <Field label="Amount spent (₹)" error={errors.amount}><input name="amount" type="number" min="0" step="0.01" value={form.amount} onChange={change} /></Field>
          </div>
          <Field label="Description (optional)"><textarea name="description" rows="2" value={form.description} onChange={change} /></Field>
          <Field label="Linked complaint (optional)" error={errors.complaintId}>
            <select name="complaintId" value={form.complaintId} onChange={change}>
              <option value="">Not linked to a complaint</option>
              {complaints.map((c) => <option key={c._id} value={c._id}>{c.complaintId} - {c.title}</option>)}
            </select>
          </Field>
          <div className="row-buttons">
            <button className="btn">{editId ? 'Save changes' : 'Add record'}</button>
            {editId && <button type="button" className="btn btn-outline" onClick={() => { setEditId(null); setForm(emptyForm); setErrors({}); }}>Cancel edit</button>}
          </div>
        </form>
      ) : (
        <Alert type="info">You can view maintenance expenses here. Only the manager can add or change them.</Alert>
      )}

      <h2>Previous maintenance records</h2>
      {data.records.length === 0 ? <p className="empty">No maintenance records yet.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Complaint</th><th>Amount</th>{isManager && <th></th>}</tr></thead>
            <tbody>
              {data.records.map((r) => (
                <tr key={r._id}>
                  <td>{showDate(r.date)}</td>
                  <td>{r.title}{r.description && <><br /><small>{r.description}</small></>}</td>
                  <td>{r.category}</td>
                  <td>{r.complaintId ? <Link to={'/complaints/' + r.complaintId._id}>{r.complaintId.complaintId}</Link> : '-'}</td>
                  <td>{money(r.amount)}</td>
                  {isManager && <td><button className="link-button" onClick={() => startEdit(r)}>Edit</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------
// 7. APP: login state and routes
// ---------------------------------------------------------------------
export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('fixit_user') || 'null'));

  // On page load, confirm the saved login is still valid.
  useEffect(() => {
    if (localStorage.getItem('fixit_token')) api('/auth/me').then((d) => setUser(d.user)).catch(() => {});
  }, []);

  function handleLogin({ token, user }) {
    localStorage.setItem('fixit_token', token);
    localStorage.setItem('fixit_user', JSON.stringify(user));
    setUser(user);
  }

  function handleLogout() {
    localStorage.removeItem('fixit_token');
    localStorage.removeItem('fixit_user');
    setUser(null);
    navigate('/');
  }

  return (
    <>
      <Navbar user={user} onLogout={handleLogout} />
      <Routes>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/register" element={user ? <Navigate to="/dashboard" /> : <Register />} />
        <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login onLogin={handleLogin} />} />

        <Route path="/dashboard" element={<Protected user={user}>{user?.role === 'manager' ? <ManagerDashboard /> : <ResidentDashboard user={user} />}</Protected>} />
        <Route path="/complaints/new" element={<Protected user={user} role="resident"><NewComplaint /></Protected>} />
        <Route path="/complaints" element={<Protected user={user} role="manager"><ManageComplaints /></Protected>} />
        <Route path="/complaints/:id" element={<Protected user={user}><ComplaintDetails user={user} /></Protected>} />
        <Route path="/maintenance" element={<Protected user={user}><Maintenance user={user} /></Protected>} />

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </>
  );
}
