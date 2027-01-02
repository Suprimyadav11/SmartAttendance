if (!process.env.VERCEL) {
    require('dotenv').config();
}
const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// Support both custom .env names and Vercel's auto-generated Supabase integration names
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('❌ ERROR: SUPABASE_URL or SUPABASE_KEY is missing! Check Vercel Environment Variables or local .env.');
}

// Initialize Supabase (prevents immediate module crash if env vars are momentarily missing)
const supabase = createClient(
    SUPABASE_URL || 'https://placeholder.supabase.co',
    SUPABASE_KEY || 'placeholder-key'
);

// Setup directories (matching the flat root layout on GitHub)
const publicPath = __dirname;
const folderPath = __dirname;
const modelsPath = __dirname;

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve Static Assets from root (HTML, manifest.json, face-api.js models)
app.use(express.static(publicPath));
app.use('/models', express.static(modelsPath));

// ==========================================
// CONTROLS & HELPERS
// ==========================================
const BATCHES = ["CSE A", "CSE B", "CSE AI/ML", "EE", "ECE", "Civil", "Mech"];
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@smartattendance.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change-me-in-env";

// Admin security middleware
function requireAdmin(req, res, next) {
    const authHeader = req.headers['x-admin-password'];
    if (!authHeader || authHeader !== ADMIN_PASSWORD) {
        return res.status(401).json({ success: false, message: "Unauthorized. Admin access required." });
    }
    next();
}

// Validate teacher credentials against Supabase (with clear terminal logs)
async function findAuthorizedTeacher(email, password) {
    if (!email || !password) {
        console.log('⚠️ Teacher auth failed: email or password was empty.');
        return null;
    }

    const cleanEmail = String(email).trim();
    const cleanPassword = String(password).trim();

    const { data, error } = await supabase
        .from('teachers')
        .select('*')
        .ilike('email', cleanEmail)
        .maybeSingle();

    if (error) {
        console.error('❌ Supabase teachers query error:', error.message);
        return null;
    }
    if (!data) {
        console.log(`⚠️ Teacher auth failed: no teacher found with email "${cleanEmail}"`);
        return null;
    }
    if (String(data.password).trim() !== cleanPassword) {
        console.log(`⚠️ Teacher auth failed: wrong password for "${cleanEmail}"`);
        return null;
    }

    return data;
}

function rollNumberComparator(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function getTodayDateString() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function getCurrentTimeString() {
    return new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' });
}

function mapStudentRow(row) {
    return {
        studentName: row.student_name,
        rollNumber: row.roll_number,
        password: row.password,
        imageFile: row.image_url,
        imageUrl: row.image_url,
        branch: row.branch,
        registeredBy: row.registered_by
    };
}

// ==========================================
// HTML VIEWS ROUTES
// ==========================================
app.get('/', (req, res) => {
    res.sendFile(path.join(folderPath, 'index.html'));
});

app.get('/register', (req, res) => {
    res.sendFile(path.join(folderPath, 'register.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(folderPath, 'login.html'));
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(folderPath, 'dashboard.html'));
});

app.get('/attendance', (req, res) => {
    res.sendFile(path.join(folderPath, 'attendance.html'));
});

app.get('/student-login', (req, res) => {
    res.sendFile(path.join(folderPath, 'student-login.html'));
});

app.get('/student-dashboard', (req, res) => {
    res.sendFile(path.join(folderPath, 'student-dashboard.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(folderPath, 'admin.html'));
});

// ==========================================
// ADMIN APIS
// ==========================================
app.post('/api/admin-login', (req, res) => {
    const { email, password } = req.body;
    if (
        email &&
        password &&
        email.trim().toLowerCase() === ADMIN_EMAIL.trim().toLowerCase() &&
        password === ADMIN_PASSWORD
    ) {
        return res.json({ success: true, token: ADMIN_PASSWORD });
    }
    console.log(`⚠️ Admin login failed for "${email}"`);
    return res.status(401).json({ success: false, message: "Invalid admin email or password." });
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    try {
        const [{ data: teachers, error: tErr }, { data: students, error: sErr }] = await Promise.all([
            supabase.from('teachers').select('*').order('id', { ascending: true }),
            supabase.from('students').select('*').order('roll_number', { ascending: true })
        ]);
        if (tErr) throw tErr;
        if (sErr) throw sErr;
        res.json({ success: true, teachers, students });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Failed to load admin data." });
    }
});

app.post('/api/admin/teachers', requireAdmin, async (req, res) => {
    try {
        const { email, password, subjects } = req.body;
        if (!email || !password || !subjects) {
            return res.status(400).json({ success: false, message: "Email, password, and subjects are required." });
        }
        const subjectList = Array.isArray(subjects)
            ? subjects.map(s => String(s).trim()).filter(Boolean)
            : String(subjects).split(',').map(s => s.trim()).filter(Boolean);

        const { error } = await supabase
            .from('teachers')
            .upsert({ email: email.trim().toLowerCase(), password, subjects: subjectList }, { onConflict: 'email' });

        if (error) throw error;
        res.json({ success: true, message: "Teacher saved successfully." });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Failed to save teacher." });
    }
});

app.delete('/api/admin/teachers/:id', requireAdmin, async (req, res) => {
    try {
        const { error } = await supabase.from('teachers').delete().eq('id', req.params.id);
        if (error) throw error;
        res.json({ success: true, message: "Teacher deleted." });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Failed to delete teacher." });
    }
});

app.patch('/api/admin/students/:rollNumber', requireAdmin, async (req, res) => {
    try {
        const { password, branch } = req.body;
        const updates = {};
        if (password) updates.password = password;
        if (branch) updates.branch = branch;

        const { error } = await supabase
            .from('students')
            .update(updates)
            .eq('roll_number', req.params.rollNumber);

        if (error) throw error;
        res.json({ success: true, message: "Student updated." });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Failed to update student." });
    }
});

app.delete('/api/admin/students/:rollNumber', requireAdmin, async (req, res) => {
    try {
        const { error } = await supabase.from('students').delete().eq('roll_number', req.params.rollNumber);
        if (error) throw error;
        res.json({ success: true, message: "Student deleted." });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Failed to delete student." });
    }
});

// ==========================================
// AUTHENTICATION APIS (TEACHER & STUDENT)
// ==========================================
app.post('/api/teacher-login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ success: false, message: "Missing required fields." });
        }

        const teacher = await findAuthorizedTeacher(email, password);
        if (!teacher) {
            return res.status(401).json({
                success: false,
                message: "Invalid teacher email or password."
            });
        }

        res.json({
            success: true,
            subjects: teacher.subjects,
            email: teacher.email
        });
    } catch (err) {
        console.error("Teacher login error:", err);
        res.status(500).json({ success: false, message: "Internal server error." });
    }
});

app.post('/api/student-login', async (req, res) => {
    try {
        const { name, rollId, password } = req.body;
        if (!name || !rollId || !password) {
            return res.status(400).json({
                success: false,
                message: "Missing credentials verification components."
            });
        }

        const cleanName = name.replace(/[^a-zA-Z0-9 ]/g, "").trim();
        const cleanRoll = rollId.replace(/[^a-zA-Z0-9-_]/g, "_").trim();

        const { data: student, error } = await supabase
            .from('students')
            .select('student_name, roll_number, password')
            .ilike('roll_number', cleanRoll)
            .maybeSingle();

        if (
            error ||
            !student ||
            student.student_name.toLowerCase() !== cleanName.toLowerCase() ||
            student.password !== password
        ) {
            return res.status(401).json({
                success: false,
                message: "Access Denied. Student details or password mismatch."
            });
        }

        res.json({ success: true });
    } catch (err) {
        console.error("Student login error:", err);
        res.status(500).json({ success: false, message: "Internal server verification failure." });
    }
});

// ==========================================
// GET BATCHES, STUDENTS & COUNT
// ==========================================
app.get('/api/get-batches', (req, res) => {
    res.json({ success: true, batches: BATCHES });
});

app.get('/api/get-students', async (req, res) => {
    try {
        const { data, error } = await supabase.from('students').select('*');
        if (error) throw error;
        res.json({ success: true, students: data.map(mapStudentRow) });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Error reading profiles dataset." });
    }
});

app.get('/api/count-students', async (req, res) => {
    try {
        const branchFilter = req.query.branch;
        let query = supabase.from('students').select('id', { count: 'exact', head: true });
        if (branchFilter) query = query.eq('branch', branchFilter);
        const { count, error } = await query;
        if (error) throw error;
        res.json({ success: true, count: count || 0 });
    } catch {
        res.json({ success: true, count: 0 });
    }
});

// ==========================================
// REGISTER STUDENT
// ==========================================
app.post('/api/register-student', async (req, res) => {
    try {
        const { studentName, rollNumber, password, image, branch, teacherEmail, teacherPassword } = req.body;

        const teacher = await findAuthorizedTeacher(teacherEmail, teacherPassword);
        if (!teacher) {
            return res.json({
                success: false,
                message: "Invalid teacher credentials. Registration must be authorized by a teacher."
            });
        }

        if (!studentName || !rollNumber || !password || !image || !branch) {
            return res.json({ success: false, message: "Missing required profile details." });
        }

        if (!BATCHES.includes(branch)) {
            return res.json({ success: false, message: "Invalid branch/batch selected." });
        }

        const safeName = studentName.replace(/[^a-zA-Z0-9 ]/g, "").trim();
        const safeRoll = rollNumber.replace(/[^a-zA-Z0-9-_]/g, "_").trim();

        const { data: existing } = await supabase
            .from('students')
            .select('roll_number')
            .eq('roll_number', safeRoll)
            .maybeSingle();

        if (existing) {
            return res.json({ success: false, message: "Roll number already registered." });
        }

        const filename = `${safeName}_${safeRoll}.png`;
        const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
        const buffer = Buffer.from(base64Data, 'base64');

        const { error: uploadError } = await supabase.storage
            .from('student-faces')
            .upload(filename, buffer, { contentType: 'image/png', upsert: true });

        if (uploadError) {
            console.error(uploadError);
            return res.json({ success: false, message: "Storage upload error." });
        }

        const { data: publicUrlData } = supabase.storage
            .from('student-faces')
            .getPublicUrl(filename);

        const { error: insertError } = await supabase.from('students').insert({
            student_name: safeName,
            roll_number: safeRoll,
            password: password,
            image_url: publicUrlData.publicUrl,
            branch: branch,
            registered_by: teacher.email
        });

        if (insertError) {
            console.error(insertError);
            return res.json({ success: false, message: "Database insert error." });
        }

        res.json({ success: true, message: `Successfully registered ${safeName}` });
    } catch (err) {
        console.error(err);
        res.json({ success: false, message: "Internal server error." });
    }
});

// ==========================================
// LOG ATTENDANCE
// ==========================================
app.post('/api/log-attendance', async (req, res) => {
    try {
        const { rollNumber, subject, batch } = req.body;
        if (!rollNumber || !subject || !batch) {
            return res.status(400).json({ success: false, message: "Roll number, subject or batch missing." });
        }

        const { data: student, error: studentErr } = await supabase
            .from('students')
            .select('*')
            .eq('roll_number', String(rollNumber).trim())
            .maybeSingle();

        if (studentErr || !student) {
            return res.status(404).json({ success: false, message: "Student not registered in database profiles." });
        }

        if (student.branch !== batch) {
            return res.status(400).json({
                success: false,
                message: `Student belongs to ${student.branch}, not ${batch}.`
            });
        }

        const todayStr = getTodayDateString();

        const { data: existingLog } = await supabase
            .from('attendance_history')
            .select('id')
            .eq('date', todayStr)
            .eq('roll', student.roll_number)
            .eq('subject', subject)
            .maybeSingle();

        if (existingLog) {
            return res.json({
                success: false,
                message: `Attendance already marked for today in ${subject}.`,
                studentName: student.student_name,
                rollNumber: student.roll_number
            });
        }

        const { error: insertErr } = await supabase.from('attendance_history').insert({
            date: todayStr,
            name: student.student_name,
            roll: student.roll_number,
            timestamp: getCurrentTimeString(),
            status: "Verified Present",
            subject: subject,
            batch: batch,
            manual: false
        });

        if (insertErr) throw insertErr;

        return res.json({
            success: true,
            message: `Attendance marked for ${student.student_name} in ${subject}`,
            studentName: student.student_name,
            rollNumber: student.roll_number
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Internal server error." });
    }
});

// ==========================================
// MANUAL PRESENT OVERRIDE
// ==========================================
app.post('/api/mark-present-manual', async (req, res) => {
    try {
        const { rollNumber, subject, batch, date, reason, teacherEmail } = req.body;
        if (!rollNumber || !subject || !batch || !date || !reason || !reason.trim()) {
            return res.status(400).json({
                success: false,
                message: "Roll number, subject, batch, date and reason are all required."
            });
        }

        const { data: student } = await supabase
            .from('students')
            .select('*')
            .eq('roll_number', String(rollNumber).trim())
            .maybeSingle();

        if (!student) {
            return res.status(404).json({ success: false, message: "Student not found in database." });
        }

        if (student.branch !== batch) {
            return res.status(400).json({
                success: false,
                message: `Student belongs to ${student.branch}, not ${batch}.`
            });
        }

        const { data: existingLog } = await supabase
            .from('attendance_history')
            .select('id')
            .eq('date', date)
            .eq('roll', student.roll_number)
            .eq('subject', subject)
            .maybeSingle();

        if (existingLog) {
            return res.json({
                success: false,
                message: `${student.student_name} is already marked present for ${subject} on ${date}.`
            });
        }

        const { error: insertErr } = await supabase.from('attendance_history').insert({
            date: date,
            name: student.student_name,
            roll: student.roll_number,
            timestamp: getCurrentTimeString(),
            status: "Manual Present",
            subject: subject,
            batch: batch,
            manual: true,
            reason: reason.trim(),
            marked_by: teacherEmail ? teacherEmail : "Unknown"
        });

        if (insertErr) throw insertErr;

        res.json({ success: true, message: `${student.student_name} marked present manually.` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Internal server error." });
    }
});

// ==========================================
// DASHBOARD ENDPOINT (Teacher View Filter)
// ==========================================
app.get('/api/get-dashboard-data', async (req, res) => {
    try {
        const selectedDateStr = req.query.date || getTodayDateString();
        const subjectFilter = req.query.subject;
        const batchFilter = req.query.batch;

        let studentQuery = supabase.from('students').select('*');
        if (batchFilter) studentQuery = studentQuery.eq('branch', batchFilter);
        const { data: relevantStudents, error: sErr } = await studentQuery;
        if (sErr) throw sErr;

        let logQuery = supabase.from('attendance_history').select('*').eq('date', selectedDateStr);
        if (subjectFilter) logQuery = logQuery.eq('subject', subjectFilter);
        if (batchFilter) logQuery = logQuery.eq('batch', batchFilter);
        const { data: logsForSelectedDay, error: lErr } = await logQuery;
        if (lErr) throw lErr;

        const totalCount = relevantStudents.length;
        const presentCount = logsForSelectedDay.length;
        const absentCount = Math.max(0, totalCount - presentCount);

        const formattedLogs = logsForSelectedDay.map(log => ({
            ...log,
            markedBy: log.marked_by
        }));

        const presentList = [...formattedLogs].sort((a, b) => rollNumberComparator(a.roll, b.roll));
        const presentRolls = new Set(formattedLogs.map(log => String(log.roll)));
        const absentList = relevantStudents
            .filter(s => !presentRolls.has(String(s.roll_number)))
            .map(s => ({ name: s.student_name, roll: s.roll_number, branch: s.branch }))
            .sort((a, b) => rollNumberComparator(a.roll, b.roll));

        res.json({
            success: true,
            totalStudents: totalCount,
            presentToday: presentCount,
            absentToday: absentCount,
            logs: formattedLogs,
            presentList,
            absentList
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: "Internal server error." });
    }
});

// ==========================================
// STUDENT PROFILE & DASHBOARD DATA
// ==========================================
app.get('/api/student-profile', async (req, res) => {
    try {
        const { rollNumber } = req.query;
        if (!rollNumber) {
            return res.status(400).json({ success: false, message: "Roll number parameter is required." });
        }

        const cleanRoll = rollNumber.replace(/[^a-zA-Z0-9-_]/g, "_").trim();
        const { data: student } = await supabase
            .from('students')
            .select('*')
            .ilike('roll_number', cleanRoll)
            .maybeSingle();

        if (!student) {
            return res.status(404).json({ success: false, message: "Student profile not found." });
        }

        res.json({
            success: true,
            studentName: student.student_name,
            rollNumber: student.roll_number,
            imageFile: student.image_url,
            class: student.branch || "BTECH CSE(B)",
            semester: "3rd Semester"
        });
    } catch (err) {
        console.error("Error fetching student profile:", err);
        res.status(500).json({ success: false, message: "Internal server error." });
    }
});

app.get('/api/get-student-dashboard-data', async (req, res) => {
    try {
        const { rollNumber } = req.query;
        if (!rollNumber) {
            return res.status(400).json({ success: false, message: "Roll number query missing." });
        }

        const cleanRoll = rollNumber.replace(/[^a-zA-Z0-9-_]/g, "_").trim();

        const [{ data: teachers, error: tErr }, { data: allLogs, error }] = await Promise.all([
            supabase.from('teachers').select('subjects'),
            supabase.from('attendance_history').select('date, roll, subject')
        ]);
        if (tErr) throw tErr;
        if (error) throw error;

        const subjectSet = new Set();
        (teachers || []).forEach(t => {
            (t.subjects || []).forEach(s => {
                const trimmed = String(s).trim();
                if (trimmed) subjectSet.add(trimmed);
            });
        });
        (allLogs || []).forEach(log => {
            if (log.subject) {
                const trimmed = String(log.subject).trim();
                if (trimmed) subjectSet.add(trimmed);
            }
        });

        const subjectsBreakdown = {};
        subjectSet.forEach(subject => {
            subjectsBreakdown[subject] = { attended: 0, totalClasses: 0, percentage: 0 };
        });

        const historyByDate = {};
        (allLogs || []).forEach(log => {
            if (!historyByDate[log.date]) historyByDate[log.date] = [];
            historyByDate[log.date].push(log);
        });

        for (const calendarDate in historyByDate) {
            const dailyLogs = historyByDate[calendarDate];
            const conductedToday = new Set();
            dailyLogs.forEach(log => {
                if (log.subject) conductedToday.add(String(log.subject).trim());
            });
            conductedToday.forEach(subject => {
                if (subjectsBreakdown[subject] !== undefined) {
                    subjectsBreakdown[subject].totalClasses += 1;
                }
            });
            dailyLogs.forEach(log => {
                const subj = log.subject ? String(log.subject).trim() : '';
                if (String(log.roll).toLowerCase() === cleanRoll.toLowerCase()) {
                    if (subjectsBreakdown[subj] !== undefined) {
                        subjectsBreakdown[subj].attended += 1;
                    }
                }
            });
        }

        for (const subject in subjectsBreakdown) {
            const stats = subjectsBreakdown[subject];
            stats.percentage = stats.totalClasses > 0 ? Math.round((stats.attended / stats.totalClasses) * 100) : 100;
        }

        res.json({ success: true, subjectsBreakdown });
    } catch (err) {
        console.error("Critical dashboard breakdown failure:", err);
        res.status(500).json({ success: false, message: "Internal metrics calculation engine failure." });
    }
});

// ==========================================
// CATCH-ALL 404 & SERVER INITIALIZATION
// ==========================================
app.use((req, res) => {
    if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/models/') ||
        req.path.endsWith('.json') ||
        req.path.includes('-shard')
    ) {
        return res.status(404).json({ success: false, message: `Not found: ${req.path}` });
    }
    return res.sendFile(path.join(folderPath, 'index.html'));
});

if (!process.env.VERCEL && require.main === module) {
    app.listen(PORT, () => {
        console.log('\n====================================');
        console.log('SMART ATTENDANCE SERVER RUNNING');
        console.log(`http://localhost:${PORT}`);
        console.log('====================================\n');
    });
}

module.exports = app;