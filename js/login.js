(async () => {
    const $ = id => document.getElementById(id);

    function showTab(name) {
        $("tab-login").classList.toggle("active", name === "login");
        $("tab-register").classList.toggle("active", name === "register");
        $("login-form").hidden = name !== "login";
        $("register-form").hidden = name !== "register";
        ["login-error", "register-error", "register-success", "login-success"].forEach(id => $(id).textContent = "");
    }
    $("tab-login").addEventListener("click", () => showTab("login"));
    $("tab-register").addEventListener("click", () => showTab("register"));

    document.querySelectorAll(".toggle-pass").forEach(btn =>
        btn.addEventListener("click", () => {
            const input = $(btn.dataset.target);
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            btn.textContent = show ? "Hide" : "Show";
        }));

    $("login-form").addEventListener("submit", async event => {
        event.preventDefault();
        const button = event.submitter;
        $("login-error").textContent = "";
        button.disabled = true;
        button.textContent = "Signing in...";

        const result = await Auth.login($("login-username").value, $("login-password").value, $("login-role").value);

        if (result.ok) { location.replace("dashboard.html"); return; }
        $("login-error").textContent = result.error;
        $("login-password").value = "";
        button.disabled = false;
        button.textContent = "Sign In";
    });

    $("register-form").addEventListener("submit", async event => {
        event.preventDefault();
        ["register-error", "register-success"].forEach(id => $(id).textContent = "");

        const password = $("reg-password").value;
        if (password !== $("reg-confirm").value) {
            $("register-error").textContent = "Passwords do not match.";
            return;
        }

        const button = event.submitter;
        button.disabled = true;
        const role = $("reg-role").value;
        const username = $("reg-username").value.trim();
        const result = await Auth.register({
            name: $("reg-name").value, username, password,
            email: $("reg-email").value.trim(), contact: $("reg-contact").value.trim()
        }, role);
        button.disabled = false;

        if (!result.ok) { $("register-error").textContent = result.error; return; }
        event.target.reset();
        showTab("login");
        $("login-username").value = username;
        const confirm = result.needsConfirm ? " Check your email and confirm your account first." : "";
        $("login-success").textContent = role === "resident"
            ? `Account created!${confirm || " You can sign in now."}`
            : `Request sent!${confirm} An administrator must approve your account before you can sign in.`;
    });
})();