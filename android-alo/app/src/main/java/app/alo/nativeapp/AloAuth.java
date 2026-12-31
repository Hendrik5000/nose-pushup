package app.alo.nativeapp;

import android.content.Context;
import org.json.JSONObject;

/** Single-worker session management. OAuth uses the system browser and PKCE code exchange. */
final class AloAuth {
    static final class Session {
        final String owner, token, refresh, email;
        final long expiresAt;
        Session(String owner, String token, String refresh, String email, long expiresAt) {
            this.owner = owner; this.token = token; this.refresh = refresh; this.email = email;
            this.expiresAt = expiresAt;
        }
    }

    private final DeviceVault vault;
    private final AloApi api;
    private volatile Session current;
    AloAuth(Context context, AloApi api) { this.vault = new DeviceVault(context); this.api = api; }
    Session snapshot() { return current; }

    String prepareLogin() throws Exception {
        if (current != null) throw new IllegalStateException("Zuerst das aktuelle Konto abmelden.");
        String verifier = NativeProtocol.verifier();
        vault.put("pkce", new JSONObject().put("verifier", verifier)
            .put("created", System.currentTimeMillis()));
        return NativeProtocol.signInUrl(verifier);
    }
    void cancelLogin() { vault.remove("pkce"); }
    Session finishLogin(String url) throws Exception {
        String code = NativeProtocol.callbackCode(url);
        JSONObject pending = vault.get("pkce");
        vault.remove("pkce");
        if (code == null || pending == null ||
            Math.abs(System.currentTimeMillis() - pending.optLong("created", 0)) > 600_000L)
            throw new IllegalStateException("Anmeldung nicht bestätigt. Bitte erneut anmelden.");
        if (current != null) throw new IllegalStateException("Konto bereits angemeldet.");
        JSONObject token = api.object("POST", NativeProtocol.SUPABASE,
            "/auth/v1/token?grant_type=pkce",
            new JSONObject().put("auth_code", code).put("code_verifier", pending.getString("verifier")), null);
        return accept(token, null);
    }

    private Session accept(JSONObject token, String expected) throws Exception {
        String access = token.optString("access_token", "");
        String refresh = token.optString("refresh_token", "");
        long expiresIn = token.optLong("expires_in", 0);
        if (access.isEmpty() || refresh.isEmpty() || expiresIn <= 0 ||
            access.length() > 16000 || refresh.length() > 4000) throw new IllegalStateException("Anmeldung nicht bestätigt.");
        JSONObject user = api.object("GET", NativeProtocol.SUPABASE, "/auth/v1/user", null, access);
        String owner = user.optString("id", "");
        if (!NativeProtocol.validId(owner) || user.optBoolean("is_anonymous", true) ||
            (expected != null && !expected.equals(owner))) throw new IllegalStateException("Konto nicht bestätigt.");
        Session confirmed = new Session(owner, access, refresh, user.optString("email", ""),
            System.currentTimeMillis() + Math.min(expiresIn, 86400L) * 1000L);
        persist(confirmed);
        current = confirmed;
        return confirmed;
    }

    private void persist(Session s) throws Exception {
        vault.put("session", new JSONObject().put("owner", s.owner).put("access_token", s.token)
            .put("refresh_token", s.refresh).put("email", s.email).put("expires", s.expiresAt));
    }

    Session restore() throws Exception {
        JSONObject saved;
        try { saved = vault.get("session"); }
        catch (Exception ex) { vault.remove("session"); throw new IllegalStateException("Gerätesitzung nicht lesbar. Bitte erneut anmelden."); }
        if (saved == null) return null;
        Session candidate = new Session(saved.getString("owner"), saved.getString("access_token"),
            saved.getString("refresh_token"), saved.optString("email", ""), saved.getLong("expires"));
        if (!NativeProtocol.validId(candidate.owner)) throw new IllegalStateException("Sitzung nicht bestätigt.");
        try {
            if (candidate.expiresAt <= System.currentTimeMillis() + 60_000) return refresh(candidate);
            JSONObject user = api.object("GET", NativeProtocol.SUPABASE, "/auth/v1/user", null, candidate.token);
            if (!candidate.owner.equals(user.optString("id")) || user.optBoolean("is_anonymous", true))
                throw new IllegalStateException("Konto nicht bestätigt.");
            current = candidate;
            return candidate;
        } catch (AloApi.Failure ex) {
            if (ex.status == 401) return refresh(candidate);
            throw ex;
        }
    }
    private Session refresh(Session prior) throws Exception {
        try {
            JSONObject token = api.object("POST", NativeProtocol.SUPABASE,
                "/auth/v1/token?grant_type=refresh_token", new JSONObject().put("refresh_token", prior.refresh), null);
            return accept(token, prior.owner);
        } catch (AloApi.Failure ex) {
            if (ex.status == 400 || ex.status == 401 || ex.status == 403) {
                current = null;
                vault.remove("session");
            }
            throw ex;
        }
    }
    Session valid() throws Exception {
        Session s = current;
        if (s == null) throw new IllegalStateException("Mit Alo-Konto anmelden.");
        if (s.expiresAt <= System.currentTimeMillis() + 60_000) return refresh(s);
        return s;
    }

    boolean signOut() {
        Session old = current;
        current = null;
        vault.remove("session");
        vault.remove("pkce");
        if (old == null) return true;
        try {
            api.request("POST", NativeProtocol.SUPABASE, "/auth/v1/logout?scope=local",
                new JSONObject(), old.token);
            return true;
        } catch (Exception e) { return false; }
    }
}
