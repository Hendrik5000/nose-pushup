import app.alo.nativeapp.NativeProtocol;
import java.net.URI;

public final class NativeProtocolTest {
    private static int assertions;
    private static void check(boolean value, String message) {
        assertions++;
        if (!value) throw new AssertionError(message);
    }
    public static void main(String[] args) {
        String verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        check(NativeProtocol.challenge(verifier).equals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"), "RFC 7636 sample");
        check(NativeProtocol.verifier().matches("[A-Za-z0-9_-]{43}"), "random PKCE shape");
        check(!NativeProtocol.verifier().equals(NativeProtocol.verifier()), "fresh verifier");
        String url = NativeProtocol.signInUrl(verifier);
        check(URI.create(url).getHost().equals("brbysefwzeokuelybkro.supabase.co"), "correct auth host");
        check(url.contains("code_challenge_method=s256"), "PKCE required");
        check(!url.contains(verifier), "verifier never in URL");
        check(NativeProtocol.callbackCode(NativeProtocol.CALLBACK+"?code=abc-123").equals("abc-123"), "valid callback");
        for (String invalid : new String[] {
            "https://alo-web.lovable.app/auth/callback?code=abc",
            "app.lovable.nosypushup://other/callback?code=abc",
            "app.lovable.nosypushup://auth/other?code=abc",
            NativeProtocol.CALLBACK+"?code=abc&code=def",
            NativeProtocol.CALLBACK+"?code=abc#error=bad",
            NativeProtocol.CALLBACK+"?access_token=secret",
            NativeProtocol.CALLBACK+"?code=abc&error=denied",
            NativeProtocol.CALLBACK+"?code=%20"
        }) check(NativeProtocol.callbackCode(invalid)==null, "reject malformed callback");
        check(NativeProtocol.allowsHost(NativeProtocol.SUPABASE+"/auth/v1/user"), "backend");
        check(NativeProtocol.allowsHost(NativeProtocol.ALO+"/native/mira"), "native Mira endpoint");
        check(!NativeProtocol.allowsHost("http://alo-web.lovable.app/native/mira"), "TLS required");
        check(!NativeProtocol.allowsHost("https://alo-web.lovable.app.evil.test/"), "no lookalike");
        check(!NativeProtocol.allowsHost("https://secret@alo-web.lovable.app/"), "no userinfo");
        String owner = "11111111-2222-4333-8444-555555555555";
        check(NativeProtocol.own("workouts","user_id",owner,"count","&limit=20").contains("user_id=eq."+owner),"owner-filtered data");
        boolean rejected=false;try {NativeProtocol.own("workouts","user_id","a&user_id=other","count","");}catch(IllegalArgumentException ex){rejected=true;}
        check(rejected,"no filter injection");
        System.out.println("Native protocol: "+assertions+" assertions passed");
    }
}
