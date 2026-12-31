package app.alo.nativeapp;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Native OAuth and request identity rules. No Android or server secret dependencies. */
public final class NativeProtocol {
    public static final String SUPABASE = "https://brbysefwzeokuelybkro.supabase.co";
    public static final String ALO = "https://alo-web.lovable.app";
    public static final String CALLBACK = "app.lovable.nosypushup://auth/callback";
    private NativeProtocol() {}

    public static String verifier() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        // API 24 has android.util.Base64 but this class is also tested on the JVM.
        return base64Url(bytes);
    }

    private static String base64Url(byte[] bytes) {
        final String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        StringBuilder out = new StringBuilder();
        int buffer = 0, bits = 0;
        for (byte b : bytes) {
            buffer = (buffer << 8) | (b & 255);
            bits += 8;
            while (bits >= 6) {
                bits -= 6;
                out.append(alphabet.charAt((buffer >> bits) & 63));
            }
        }
        if (bits > 0) out.append(alphabet.charAt((buffer << (6 - bits)) & 63));
        return out.toString();
    }

    public static String challenge(String verifier) {
        if (verifier == null || !verifier.matches("[A-Za-z0-9._~-]{43,128}"))
            throw new IllegalArgumentException("Invalid PKCE verifier");
        try {
            return base64Url(MessageDigest.getInstance("SHA-256")
                .digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (Exception e) { throw new IllegalStateException("PKCE unavailable"); }
    }

    public static String encode(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) { throw new IllegalArgumentException("Invalid argument"); }
    }

    public static String signInUrl(String verifier) {
        return SUPABASE + "/auth/v1/authorize?provider=google&redirect_to=" + encode(CALLBACK)
                + "&code_challenge=" + encode(challenge(verifier)) + "&code_challenge_method=s256";
    }

    public static String callbackCode(String raw) {
        if (raw == null || raw.length() > 4096) return null;
        try {
            URI u = URI.create(raw);
            if (!"app.lovable.nosypushup".equals(u.getScheme()) || !"auth".equals(u.getHost())
                || !"/callback".equals(u.getPath()) || u.getPort() != -1 ||
                u.getUserInfo() != null || u.getRawFragment() != null) return null;
            Map<String, String> params = new HashMap<>();
            String query = u.getRawQuery();
            if (query == null) return null;
            for (String pair : query.split("&")) {
                String[] parts = pair.split("=", 2);
                if (parts.length != 2) return null;
                String key = URLDecoder.decode(parts[0], "UTF-8");
                String value = URLDecoder.decode(parts[1], "UTF-8");
                if (!key.equals("code") && !key.equals("error") && !key.equals("error_code")
                    && !key.equals("error_description")) return null;
                if (params.put(key, value) != null) return null;
            }
            if (params.containsKey("error") || params.containsKey("error_code") ||
                params.containsKey("error_description")) return null;
            String code = params.get("code");
            return code != null && code.matches("[A-Za-z0-9._~-]{1,512}") ? code : null;
        } catch (Exception e) { return null; }
    }

    public static boolean validId(String value) {
        if (value == null || !value.matches("[0-9a-fA-F-]{36}")) return false;
        try { return UUID.fromString(value).toString().equalsIgnoreCase(value); }
        catch (IllegalArgumentException ex) { return false; }
    }

    public static String own(String table, String column, String owner, String select, String extra) {
        if (!validId(owner) || !table.matches("[a-z_]+") || !column.matches("[a-z_]+"))
            throw new IllegalArgumentException("Invalid account filter");
        return "/rest/v1/" + table + "?select=" + encode(select) + "&" + column + "=eq." + owner + extra;
    }

    public static boolean allowsHost(String url) {
        try {
            URI u = URI.create(url);
            if (!"https".equals(u.getScheme()) || u.getUserInfo() != null || u.getPort() != -1) return false;
            return "brbysefwzeokuelybkro.supabase.co".equals(u.getHost()) ||
                    "alo-web.lovable.app".equals(u.getHost());
        } catch (Exception e) { return false; }
    }
}
