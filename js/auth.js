// ======================================
// BARANGAY KONECT - AUTHENTICATION (Supabase Auth + database)
// Load this BEFORE app.js (no defer).
// ======================================
const Auth = (() => {
    const IDLE_MS = 15 * 60 * 1000;      // auto logout after 15 min idle
    const PAGE_ACCESS = {
        facilities: ["admin"], users: ["admin"], history: ["admin", "staff"]
    };
    const ROLE_NAMES = { admin: "an Administrator", staff: "a Staff member", resident: "a Resident" };
    let current = null;
    let lastError = "";

    async function fetchProfile() {
        const { data: { session } } = await db.auth.getSession();
        if (!session) return null;
        const { data, error } = await db.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
        if (error) { console.error("Profile load failed:", error); lastError = error.message; }
        return data || null;
    }

    const shape = p => ({
        id: p.id, username: p.username, name: p.full_name, role: p.role,
        email: p.email || "", contact: p.contact || ""
    });

    async function getProfile() {
        const p = await fetchProfile();
        return p && p.status === "active" ? shape(p) : null;
    }

    function validate({ name, username, password, email, contact }) {
        if (!name || name.trim().length < 2) return "Enter your full name.";
        if (!/^[a-zA-Z0-9_]{4,20}$/.test(username))
            return "Username must be 4-20 letters, numbers, or underscores.";
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
            return "Password needs 8+ characters with at least one letter and one number.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim()))
            return "Enter a valid email address.";
        if (!contact || contact.replace(/\D/g, "").length < 7)
            return "Enter a valid contact number.";
        return null;
    }

    // Residents are active at once. Staff/Admin requests wait for an admin (enforced by the database).
    async function register(info, role = "resident") {
        const error = validate(info);
        if (error) return { ok: false, error };
        const { data: taken } = await db.rpc("username_taken", { u: info.username });
        if (taken) return { ok: false, error: "That username is already taken." };

        const { data, error: err } = await db.auth.signUp({
            email: info.email.trim(), password: info.password,
            options: { data: {
                username: info.username.toLowerCase(), full_name: info.name.trim(),
                contact: info.contact.trim(), requested_role: role
            } }
        });
        if (err) return { ok: false, error: /registered|already/i.test(err.message)
            ? "That email is already registered." : err.message };
        const needsConfirm = !data.session;
        if (data.session) await db.auth.signOut();
        return { ok: true, needsConfirm };
    }

    async function login(identifier, password, role) {
        let email = (identifier || "").trim();
        if (!email) return { ok: false, error: "Enter your username or email." };
        if (!email.includes("@")) {
            const { data } = await db.rpc("email_for_username", { u: email });
            if (!data) return { ok: false, error: "Invalid username or password." };
            email = data;
        }
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) {
            if (/not confirmed/i.test(error.message))
                return { ok: false, error: "Please confirm your email first. Check your inbox." };
            if (/rate|too many/i.test(error.message))
                return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
            return { ok: false, error: "Invalid username or password." };
        }
        const p = await fetchProfile();
        const fail = async msg => { await db.auth.signOut(); return { ok: false, error: msg }; };
        if (!p) return fail("Account not found. Contact the administrator." + (lastError ? ` (${lastError})` : ""));
        if (role && p.role !== role)
            return fail(`This account belongs to ${ROLE_NAMES[p.role]}. Please choose the correct role in "Sign in as".`);
        if (p.status === "pending") return fail("Your account is still waiting for administrator approval.");
        if (p.status === "disabled") return fail("This account has been disabled. Contact the administrator.");
        return { ok: true };
    }

    async function logout() {
        await db.auth.signOut();
        location.replace("index.html");
    }

    // Call once on every protected page. Returns the signed-in person, or redirects to the login page.
    async function requireLogin() {
        const p = await getProfile();
        if (!p) { location.replace("index.html"); return null; }
        current = p;
        document.documentElement.style.visibility = "";

        let timer;
        const reset = () => { clearTimeout(timer); timer = setTimeout(logout, IDLE_MS); };
        ["click", "keydown", "mousemove", "scroll"].forEach(evt => addEventListener(evt, reset));
        reset();
        db.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") location.replace("index.html"); });
        addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
        return p;
    }

    const getSession = () => current;
    const canAccess = page => {
        const allowed = PAGE_ACCESS[page];
        return !!current && (!allowed || allowed.includes(current.role));
    };

    return { getProfile, register, login, logout, requireLogin, getSession, canAccess };
})();