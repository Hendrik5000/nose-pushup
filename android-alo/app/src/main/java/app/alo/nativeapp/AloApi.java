package app.alo.nativeapp;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

/** Only public client credentials and an authenticated owner's bearer. Never log HTTP bodies. */
final class AloApi {
    private static final String PUBLISHABLE = "sb_publishable_1VjnlO9HEBC7Dca-RbAHvg_qb8C71v7";
    static final class Failure extends Exception {
        final int status;
        Failure(int status) { super(status == 401 || status == 403 ? "Anmeldung oder Berechtigung nicht bestätigt." :
            status == 429 ? "Bitte kurz warten." : "Verbindung zu Alo nicht verfügbar."); this.status = status; }
    }
    Object request(String method, String origin, String path, JSONObject body, String bearer) throws Exception {
        if ((!origin.equals(NativeProtocol.SUPABASE) && !origin.equals(NativeProtocol.ALO)) ||
            !path.startsWith("/") || path.startsWith("//") || !NativeProtocol.allowsHost(origin + path))
            throw new IllegalArgumentException("Unzulässiges Ziel.");
        HttpsURLConnection c = (HttpsURLConnection) new URL(origin + path).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(12000);
        c.setReadTimeout(origin.equals(NativeProtocol.ALO) ? 75000 : 15000);
        c.setRequestMethod(method);
        c.setRequestProperty("Accept", "application/json");
        if (origin.equals(NativeProtocol.SUPABASE)) c.setRequestProperty("apikey", PUBLISHABLE);
        if (bearer != null) c.setRequestProperty("Authorization", "Bearer " + bearer);
        try {
        if (body != null) {
            byte[] data = body.toString().getBytes(StandardCharsets.UTF_8);
            if (data.length > 32768) throw new IllegalArgumentException("Eingabe zu lang.");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            if (path.startsWith("/rest/v1/messages")) c.setRequestProperty("Prefer", "return=representation");
            c.setFixedLengthStreamingMode(data.length);
            try (OutputStream out = c.getOutputStream()) { out.write(data); }
        }
            int status = c.getResponseCode();
            if (status < 200 || status >= 300) throw new Failure(status);
            if (status == 204) return JSONObject.NULL;
            try (InputStream input = c.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                int n;
                while ((n = input.read(buffer)) != -1) {
                    if (output.size() + n > 1024 * 1024) throw new IllegalStateException("Antwort zu groß.");
                    output.write(buffer, 0, n);
                }
                if (output.size() == 0) return JSONObject.NULL;
                return new JSONTokener(output.toString("UTF-8")).nextValue();
            }
        } finally { c.disconnect(); }
    }
    JSONObject object(String method, String origin, String path, JSONObject body, String token) throws Exception {
        Object result = request(method, origin, path, body, token);
        if (!(result instanceof JSONObject)) throw new IllegalStateException("Unerwartete Antwort.");
        return (JSONObject) result;
    }
    JSONArray array(String method, String path, JSONObject body, String token) throws Exception {
        Object result = request(method, NativeProtocol.SUPABASE, path, body, token);
        if (!(result instanceof JSONArray)) throw new IllegalStateException("Unerwartete Antwort.");
        return (JSONArray) result;
    }
}
