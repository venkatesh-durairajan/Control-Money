import { useState, useEffect } from "react";

function Code({ auth, factor, done }) {
  const [error, say] = useState("");
  const [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const code = new FormData(event.currentTarget).get("code");
        wait(true);
        try {
          const { error } = await auth.mfa.challengeAndVerify({
            factorId: factor.id,
            code,
          });
          if (error) throw error;
          done();
        } catch {
          say("Verification failed. Check your code and try again.");
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Authenticator code
        <input
          required
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
        />
      </label>
      <button disabled={busy} className="primary">
        Verify code
      </button>
      <small role="status">{error}</small>
    </form>
  );
}

export function Gate({ auth, children }) {
  const [gate, set] = useState(null);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const { data, error } = await auth.mfa.listFactors();
        if (error) throw error;
        let challenge = null;
        if (data.totp.length) {
          const level = await auth.mfa.getAuthenticatorAssuranceLevel();
          if (level.error) throw level.error;
          if (level.data.currentLevel !== "aal2") challenge = data.totp[0];
        }
        if (active) set({ challenge });
      } catch {
        if (active) set({ error: true });
      }
    }
    check();
    return () => {
      active = false;
    };
  }, [auth]);
  if (gate && !gate.error && !gate.challenge) return children;
  return (
    <main className="welcome">
      <section>
        <h1>
          {gate?.challenge
            ? "Two-step sign-in"
            : gate?.error
              ? "Could not verify account"
              : "Checking account…"}
        </h1>
        {gate?.challenge && (
          <Code auth={auth} factor={gate.challenge} done={() => set({})} />
        )}
        {gate?.error && (
          <button onClick={() => location.reload()}>Retry</button>
        )}
        <button onClick={() => auth.signOut({ scope: "local" })}>
          Sign out
        </button>
      </section>
    </main>
  );
}
