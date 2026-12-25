import { useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";

export default function Login({ auth, recovery, done, expired }) {
  const [reset, toggle] = useState(false);
  const [busy, wait] = useState(false);
  const [message, say] = useState(expired ? "Link expired. Request a new password email." : "");
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = form.get("email")?.trim();
    const password = form.get("password");
    wait(true);
    say("");
    try {
      if (recovery) {
        if (password !== form.get("confirm")) return say("Passwords do not match.");
        const { error } = await auth.updateUser({ password });
        if (error) return say(error.message);
        done();
      } else if (reset) {
        const { error } = await auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/",
        });
        say(error ? "Unable to send email. Wait a minute and retry." :
          "If this email is registered, check your inbox for a password link.");
      } else {
        localStorage.setItem("cm-remember", form.has("remember") ? "yes" : "no");
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) say("Sign-in failed. Check your email and password or reset your password.");
      }
    } catch {
      say("Unable to connect. Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <main className="welcome">
      <section>
        <strong><ChartNoAxesCombined /> Control Money</strong>
        <h1>{recovery ? "Choose a password" : reset ? "Set or reset password" : "Welcome back"}</h1>
        {reset && <p>Enter your existing portfolio email to receive a secure link.</p>}
        <form onSubmit={submit}>
          {!recovery && <label>Email<input required type="email" name="email" autoComplete="username" /></label>}
          {!reset && <label>{recovery ? "New password (12+ characters)" : "Password"}
            <input required type="password" name="password" minLength={recovery ? 12 : undefined}
              autoComplete={recovery ? "new-password" : "current-password"} />
          </label>}
          {recovery && <label>Confirm password<input required type="password" name="confirm" autoComplete="new-password" /></label>}
          {!reset && !recovery && <label className="remember"><input type="checkbox" name="remember" />Remember me on this device</label>}
          <button disabled={busy} className="primary">
            {busy ? "Please wait…" : recovery ? "Save password" : reset ? "Send password link" : "Sign in"}
          </button>
          <button disabled={busy} type="button" onClick={async () => {
            if (recovery) {
              await auth.signOut({scope:"local"});
              return;
            }
            toggle(!reset);
            say("");
          }}>{reset || recovery ? "Back to sign in" : "Set or reset password"}</button>
        </form>
        <div role="status">{message}</div>
      </section>
    </main>
  );
}
