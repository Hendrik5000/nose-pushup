package app.alo.nativeapp;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Alo's first native Android UI. All screens are Android Views, not browser content. */
public final class MainActivity extends Activity {
    private static final int BLACK = 0xff000000, CARD = 0xff17191d, FG = 0xfff1f3f5,
        MUTED = 0xffb7bcc5, ACCENT = 0xffb7d8ff, BORDER = 0xff35383f;
    private static final String[] TABS = {"Mira", "Nexus", "Training", "Health", "Konto"};
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler ticker = new Handler(Looper.getMainLooper());
    private final AloApi api = new AloApi();
    private AloAuth auth;
    private LinearLayout root, body, dock;
    private ScrollView scroll;
    private String screen = "Mira";
    private String notice = "";
    private int generation = 0;
    private volatile int accountGeneration = 0;
    private boolean loginInProgress, signingOut, miraBusy;
    private final ArrayList<JSONObject> miraHistory = new ArrayList<>();
    private String miraDraft = "";
    private long timerStart, timerElapsed;
    private TextView timerValue;
    private String chatId, chatName, chatPeerId;
    private boolean chatFriend, chatSending;
    private String chatDraft = "", pendingMessageId, pendingMessageText, pendingChatId;
    private LinearLayout messageList;
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (timerValue != null && screen.equals("Training")) timerValue.setText(formatTimer());
            if (timerStart > 0) ticker.postDelayed(this, 250);
        }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        auth = new AloAuth(this, api);
        getWindow().setStatusBarColor(BLACK);
        getWindow().setNavigationBarColor(BLACK);
        render();
        String incoming = getIntent() == null ? null : getIntent().getDataString();
        if (incoming != null) {
            handleCallback(incoming);
        } else {
            int ag = accountGeneration;
            worker.execute(() -> {
                try {
                    AloAuth.Session restored = auth.restore();
                    postAccount(ag, () -> {
                        if (restored != null) { notice = ""; render(); }
                    });
                } catch (Exception ex) {
                    postAccount(ag, () -> { notice = "Anmeldung nicht bestätigt. Bitte erneut versuchen."; render(); });
                }
            });
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(new Intent(this, MainActivity.class)); // do not retain authorization codes.
        if (intent != null && intent.getDataString() != null) handleCallback(intent.getDataString());
    }

    private void postAccount(int expected, Runnable action) {
        runOnUiThread(() -> { if (!isFinishing() && !isDestroyed() && accountGeneration == expected) action.run(); });
    }

    private void beginLogin() {
        if (loginInProgress || signingOut || auth.snapshot() != null) return;
        loginInProgress = true;
        notice = "Google-Anmeldung wird geöffnet…";
        render();
        final int ag = ++accountGeneration;
        worker.execute(() -> {
            try {
                String url = auth.prepareLogin();
                postAccount(ag, () -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                        notice = "Schließe die Google-Anmeldung ab. Alo öffnet sich anschließend wieder.";
                    } catch (RuntimeException ex) {
                        loginInProgress = false;
                        notice = "Kein Browser für die sichere Google-Anmeldung verfügbar.";
                    }
                    render();
                });
            } catch (Exception ex) {
                postAccount(ag, () -> { loginInProgress = false; notice = "Anmeldung konnte nicht gestartet werden."; render(); });
            }
        });
    }

    private void handleCallback(String url) {
        if (NativeProtocol.callbackCode(url) == null) {
            loginInProgress = false;
            notice = "Google-Anmeldung wurde nicht bestätigt. Bitte erneut versuchen.";
            render();
            return;
        }
        if (auth.snapshot() != null || signingOut) return;
        loginInProgress = true;
        notice = "Alo-Konto wird geprüft…";
        render();
        final int ag = accountGeneration;
        setIntent(new Intent(this, MainActivity.class));
        worker.execute(() -> {
            try {
                auth.finishLogin(url);
                postAccount(ag, () -> {
                    loginInProgress = false;
                    notice = "Mit deinem Alo-Konto verbunden.";
                    clearConversationState();
                    navigate("Mira");
                });
            } catch (Exception ex) {
                postAccount(ag, () -> {
                    loginInProgress = false;
                    notice = "Anmeldung nicht bestätigt. Prüfe, ob die native OAuth-Rückleitung freigegeben ist.";
                    render();
                });
            }
        });
    }

    private void clearConversationState() {
        miraHistory.clear();
        miraDraft = "";
        miraBusy = false;
        chatId = null; chatName = null; chatPeerId = null; chatFriend = false;
        chatDraft = ""; chatSending = false;
        pendingMessageId = null; pendingMessageText = null; pendingChatId = null;
    }

    private void signOut() {
        if (signingOut) return;
        new AlertDialog.Builder(this).setTitle("Dieses Gerät abmelden?")
            .setMessage("Dein Alo-Konto und seine Daten bleiben bestehen. Nur diese Android-Sitzung wird beendet.")
            .setNegativeButton("Abbrechen", null)
            .setPositiveButton("Abmelden", (d, w) -> {
                final int ag = ++accountGeneration;
                signingOut = true;
                loginInProgress = false;
                clearConversationState();
                notice = "Dieses Gerät wird abgemeldet…";
                navigate("Konto");
                worker.execute(() -> {
                    try {
                        boolean revoked = auth.signOut();
                        postAccount(ag, () -> {
                            signingOut = false;
                            notice = revoked ? "Dieses Gerät ist abgemeldet." : "Lokal abgemeldet. Server-Widerruf nicht bestätigt.";
                            render();
                        });
                    } catch (Exception ex) {
                        postAccount(ag, () -> {
                            signingOut = false;
                            notice = "Lokale Abmeldung konnte nicht sicher bestätigt werden. Bitte App-Daten prüfen.";
                            render();
                        });
                    }
                });
            }).show();
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private LinearLayout vertical() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }
    private GradientDrawable rounded(int fill, int stroke, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill); d.setCornerRadius(dp(radius)); if (stroke != 0) d.setStroke(dp(1), stroke);
        return d;
    }
    private TextView text(String value, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value); t.setTextSize(sp); t.setTextColor(color);
        t.setTypeface(Typeface.DEFAULT, bold ? Typeface.BOLD : Typeface.NORMAL);
        t.setLineSpacing(dp(2), 1.08f);
        t.setTextIsSelectable(false);
        return t;
    }
    private void gap(LinearLayout l, int h) {
        View space = new View(this); l.addView(space, new LinearLayout.LayoutParams(1, dp(h)));
    }
    private void line(LinearLayout l, String value, int sp, int color, boolean bold) {
        l.addView(text(value, sp, color, bold), new LinearLayout.LayoutParams(-1, -2));
    }
    private LinearLayout card(LinearLayout container, String title) {
        LinearLayout c = vertical();
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        c.setBackground(rounded(CARD, BORDER, 18));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.bottomMargin = dp(12);
        container.addView(c, p);
        if (!title.isEmpty()) { line(c, title, 17, FG, true); gap(c, 8); }
        return c;
    }
    private Button button(LinearLayout l, String label, boolean primary, Runnable click) {
        Button b = new Button(this);
        b.setAllCaps(false); b.setText(label); b.setTextSize(15);
        b.setTextColor(primary ? BLACK : FG);
        b.setBackground(rounded(primary ? ACCENT : CARD, primary ? 0 : BORDER, 16));
        b.setMinHeight(dp(48)); b.setPadding(dp(14), dp(10), dp(14), dp(10));
        b.setOnClickListener(v -> click.run());
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(8); l.addView(b, p);
        return b;
    }
    private EditText input(String hint, String initial, int max) {
        EditText e = new EditText(this);
        e.setText(initial); e.setHint(hint); e.setTextColor(FG); e.setHintTextColor(MUTED);
        e.setTextSize(16); e.setBackground(rounded(BLACK, BORDER, 18));
        e.setPadding(dp(14), dp(12), dp(14), dp(12));
        e.setFilters(new android.text.InputFilter[]{ new android.text.InputFilter.LengthFilter(max) });
        e.setMinHeight(dp(58)); e.setMaxLines(5);
        e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        return e;
    }
    private void watch(EditText field, java.util.function.Consumer<String> action) {
        field.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int c, int f) {}
            public void onTextChanged(CharSequence s, int a, int before, int c) { action.accept(s.toString()); }
            public void afterTextChanged(android.text.Editable e) {}
        });
    }
    private String clean(String s, int max) { return s == null ? "" : s.substring(0, Math.min(s.length(), max)); }
    private String day() { return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date()); }
    private String val(JSONObject o, String key) {
        return !o.has(key) || o.isNull(key) ? "nicht erfasst" : o.optString(key, "nicht erfasst");
    }
    private String shown(JSONObject o, String key, String unit) {
        return !o.has(key) || o.isNull(key) ? "nicht erfasst" : o.optString(key) + (unit.isEmpty() ? "" : " " + unit);
    }
    private String measured(JSONObject o, String key, String unit) {
        double value = o.optDouble(key, Double.NaN);
        return !Double.isFinite(value) || value <= 0 ? "nicht erfasst" : shown(o,key,unit);
    }
    private void header(String title, String subtitle) {
        TextView t = text(title, 30, FG, true);
        if (android.os.Build.VERSION.SDK_INT >= 28) t.setAccessibilityHeading(true);
        body.addView(t);
        if (!subtitle.isEmpty()) line(body, subtitle, 14, MUTED, false);
        gap(body, 18);
    }
    private boolean connected() { return !signingOut && auth.snapshot() != null; }

    private void navigate(String next) {
        screen = next;
        if (!next.equals("Nexus")) { chatId = null; chatName = null; chatPeerId = null; chatDraft = ""; }
        render();
    }

    private void render() {
        generation++;
        timerValue = null;
        messageList = null;
        root = vertical();
        root.setBackgroundColor(BLACK);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        body = vertical();
        body.setPadding(dp(16), dp(18), dp(16), dp(20));
        scroll.addView(body, new ScrollView.LayoutParams(-1, -2));
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        dock = new LinearLayout(this);
        dock.setOrientation(LinearLayout.HORIZONTAL); dock.setGravity(Gravity.CENTER);
        dock.setPadding(dp(5), dp(8), dp(5), dp(8));
        dock.setBackground(rounded(0xff0f1013, BORDER, 18));
        for (String name : TABS) {
            TextView tab = text(name, 12, name.equals(screen) ? BLACK : MUTED, true);
            tab.setGravity(Gravity.CENTER); tab.setContentDescription(name + (name.equals(screen) ? ", ausgewählt" : ""));
            tab.setClickable(true); tab.setFocusable(true); tab.setMinHeight(dp(48));
            tab.setBackground(rounded(name.equals(screen) ? ACCENT : 0xff0f1013, 0, 14));
            tab.setOnClickListener(v -> navigate(name));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(50), 1);
            p.leftMargin = dp(2); p.rightMargin = dp(2);
            dock.addView(tab, p);
        }
        root.addView(dock, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
        root.requestApplyInsets();
        if (!notice.isEmpty()) {
            LinearLayout c = card(body, "");
            line(c, notice, 14, MUTED, false);
        }
        switch (screen) {
            case "Nexus": nexus(); break;
            case "Training": training(); break;
            case "Health": health(); break;
            case "Konto": account(); break;
            default: mira();
        }
    }

    private void loginCard() {
        LinearLayout c = card(body, "Dein Alo-Konto");
        line(c, "Melde dich mit demselben Google-Konto wie in Alo an. Deine bestehende Konto-ID und Cloud-Daten bleiben erhalten.", 15, MUTED, false);
        Button login = button(c, loginInProgress ? "Anmeldung läuft…" : "Mit Google anmelden", true, this::beginLogin);
        login.setEnabled(!loginInProgress && !signingOut);
        if (loginInProgress) button(c, "Anmeldung abbrechen", false, () -> {
            int ag = ++accountGeneration; loginInProgress = false;
            worker.execute(auth::cancelLogin);
            postAccount(ag, () -> { notice = "Anmeldung abgebrochen."; render(); });
        });
    }

    @FunctionalInterface interface Job<T> { T run(AloAuth.Session session) throws Exception; }
    @FunctionalInterface interface Result<T> { void show(T result); }
    private <T> void load(Job<T> job, Result<T> show, String fail) {
        final int g = generation, ag = accountGeneration;
        final AloAuth.Session captured = auth.snapshot();
        if (captured == null || signingOut) return;
        worker.execute(() -> {
            try {
                AloAuth.Session s = auth.valid();
                if (accountGeneration != ag || !s.owner.equals(captured.owner)) return;
                T result = job.run(s);
                postAccount(ag, () -> {
                    AloAuth.Session now = auth.snapshot();
                    if (generation == g && now != null && now.owner.equals(captured.owner)) show.show(result);
                });
            } catch (Exception e) {
                postAccount(ag, () -> {
                    if (generation == g) {
                        if (auth.snapshot() == null) { notice = "Deine Anmeldung ist abgelaufen. Bitte erneut anmelden."; render(); }
                        else line(body, fail, 14, MUTED, false);
                    }
                });
            }
        });
    }
    private JSONObject first(JSONArray data) throws Exception {
        return data.length() > 0 ? data.getJSONObject(0) : new JSONObject();
    }
    private JSONObject profile(AloAuth.Session s) throws Exception {
        return first(api.array("GET", NativeProtocol.own("profiles", "id", s.owner,
            "display_name,level,xp,current_streak,daily_goal", "&limit=1"), null, s.token));
    }

    private void mira() {
        header("Mira", "Deine KI · native Android-Oberfläche");
        if (!connected()) { loginCard(); return; }
        line(body, "Gemini verwendet deinen im Alo-Konto gespeicherten Schlüssel. Es gilt dein Anbieter-Kontingent. Dieser native Chatverlauf bleibt vorerst in der aktuellen Sitzung.", 14, MUTED, false);
        gap(body, 12);
        if (miraHistory.isEmpty()) line(body, "Hallo. Wobei kann ich dir helfen?", 22, FG, true);
        for (JSONObject entry : miraHistory) {
            LinearLayout bubble = card(body, entry.optString("role").equals("user") ? "Du" : "Mira");
            line(bubble, entry.optString("content"), 16, FG, false);
        }
        if (miraBusy) line(body, "Mira antwortet…", 14, MUTED, false);
        EditText draft = input("Deine Frage an Mira", miraDraft, 4000);
        draft.setEnabled(!miraBusy); watch(draft, s -> miraDraft = s);
        body.addView(draft);
        Button send = button(body, "Senden · Gemini Flash-Lite", true, () -> sendMira(draft.getText().toString()));
        send.setEnabled(!miraBusy);
    }

    private void sendMira(String value) {
        final String prompt = value.trim();
        final AloAuth.Session original = auth.snapshot();
        if (miraBusy || prompt.isEmpty() || original == null || signingOut) return;
        final JSONArray messages = new JSONArray();
        try {
            int total = prompt.length();
            ArrayList<JSONObject> previous = new ArrayList<>();
            for (int i = miraHistory.size() - 1; i >= 0 && previous.size() < 15; i--) {
                JSONObject m = miraHistory.get(i);
                int count = m.optString("content").length();
                if (total + count > 11000) break;
                previous.add(0, m); total += count;
            }
            for (JSONObject m : previous) messages.put(m);
            if (messages.length() > 0 && messages.getJSONObject(0).optString("role").equals("assistant"))
                messages.remove(0);
            messages.put(new JSONObject().put("role", "user").put("content", prompt));
            miraBusy = true; miraDraft = prompt; notice = ""; render();
            final int ag = accountGeneration;
            worker.execute(() -> {
                try {
                    AloAuth.Session s = auth.valid();
                    if (accountGeneration != ag || !original.owner.equals(s.owner)) return;
                    JSONObject response = api.object("POST", NativeProtocol.ALO, "/native/mira",
                        new JSONObject().put("expectedUserId", s.owner).put("messages", messages), s.token);
                    String reply = clean(response.optString("reply"), 16000);
                    if (reply.isEmpty()) throw new IllegalStateException("Keine Antwort.");
                    postAccount(ag, () -> {
                        try {
                            miraHistory.add(new JSONObject().put("role", "user").put("content", prompt));
                            miraHistory.add(new JSONObject().put("role", "assistant").put("content", reply));
                            while (miraHistory.size() > 40) { miraHistory.remove(0); miraHistory.remove(0); }
                        } catch (Exception ignored) {}
                        miraDraft = ""; miraBusy = false;
                        if (screen.equals("Mira")) render();
                    });
                } catch (Exception ex) {
                    postAccount(ag, () -> {
                        miraBusy = false;
                        notice = "Mira konnte nicht antworten. Prüfe Anmeldung, gespeicherten Gemini-Key oder Kontingent. Dein Entwurf bleibt erhalten.";
                        if (screen.equals("Mira")) render();
                    });
                }
            });
        } catch (Exception ex) {
            miraBusy = false; notice = "Die Nachricht konnte nicht vorbereitet werden."; render();
        }
    }

    private void nexus() {
        header("Nexus", chatId == null ? "Deine Direktchats" : clean(chatName, 100));
        if (!connected()) { loginCard(); return; }
        if (chatId != null) { chatScreen(); return; }
        button(body, "Chats aktualisieren", false, this::render);
        LinearLayout list = card(body, "Unterhaltungen");
        line(list, "Lädt…", 14, MUTED, false);
        load(s -> api.array("POST", "/rest/v1/rpc/get_my_dms", new JSONObject(), s.token), rows -> {
            list.removeAllViews();
            if (rows.length() == 0) { line(list, "Keine Direktchats vorhanden.", 15, MUTED, false); return; }
            for (int i = 0; i < Math.min(rows.length(), 100); i++) {
                JSONObject row = rows.optJSONObject(i); if (row == null) continue;
                String id = row.optString("conversation_id");
                String peer = row.optString("other_id");
                if (!NativeProtocol.validId(id) || !NativeProtocol.validId(peer)) continue;
                String name = clean(row.optString("other_name", "Kontakt"), 100);
                boolean friend = row.optBoolean("is_friend");
                button(list, name.isEmpty() ? "Kontakt" : name, false, () -> {
                    chatId = id; chatPeerId = peer; chatName = name; chatFriend = friend;
                    chatDraft = ""; chatSending = false; render();
                });
            }
        }, "Direktchats konnten nicht geladen werden.");
    }

    private void chatScreen() {
        button(body, "Zurück zu Direktchats", false, () -> { chatId = null; chatDraft = ""; render(); });
        button(body, "Nachrichten aktualisieren", false, this::render);
        messageList = card(body, "Letzte 60 Nachrichten");
        line(messageList, "Lädt…", 14, MUTED, false);
        final String id = chatId, peer = chatPeerId;
        load(s -> api.array("GET", "/rest/v1/messages?select=id,user_id,content,created_at,attachment_type&conversation_id=eq." +
            id + "&room_id=is.null&order=created_at.desc&limit=60", null, s.token), rows -> {
            messageList.removeAllViews();
            if (rows.length() == 0) line(messageList, "Noch keine Nachrichten.", 14, MUTED, false);
            AloAuth.Session owner = auth.snapshot();
            for (int i = rows.length() - 1; i >= 0; i--) {
                JSONObject row = rows.optJSONObject(i); if (row == null || owner == null) continue;
                String sender = row.optString("user_id");
                if (!sender.equals(owner.owner) && !sender.equals(peer)) continue;
                gap(messageList, 8);
                line(messageList, sender.equals(owner.owner) ? "Du" : clean(chatName,100), 13, ACCENT, true);
                line(messageList, clean(row.optString("content"), 4000), 16, FG, false);
                if (!row.isNull("attachment_type") && row.has("attachment_type"))
                    line(messageList, "Anhang · in dieser nativen Version noch nicht geöffnet", 13, MUTED, false);
            }
        }, "Nachrichten konnten nicht geladen werden.");
        if (!chatFriend) { line(body, "Nachrichtenversand ist nur für bestehende Freunde freigegeben.", 14, MUTED, false); return; }
        EditText input = input("Nachricht", chatDraft, 2000);
        watch(input, s -> chatDraft = s); input.setEnabled(!chatSending);
        body.addView(input);
        Button send = button(body, chatSending ? "Sendet…" : "Nachricht senden", true,
            () -> sendChat(input.getText().toString()));
        send.setEnabled(!chatSending);
    }

    private void sendChat(String value) {
        String message = value.trim();
        AloAuth.Session original = auth.snapshot();
        if (original == null || chatSending || !chatFriend || message.isEmpty() ||
            !NativeProtocol.validId(chatId) || signingOut) return;
        String id = chatId;
        if (!id.equals(pendingChatId) || !message.equals(pendingMessageText)) {
            pendingMessageId = UUID.randomUUID().toString();
            pendingMessageText = message; pendingChatId = id;
        }
        final String sendId = pendingMessageId;
        chatSending = true; chatDraft = message; notice = ""; render();
        final int ag = accountGeneration;
        worker.execute(() -> {
            try {
                AloAuth.Session s = auth.valid();
                if (accountGeneration != ag || !s.owner.equals(original.owner)) return;
                JSONObject payload = new JSONObject().put("id", sendId).put("user_id", s.owner)
                    .put("conversation_id", id).put("content", message);
                JSONArray result;
                try { result = api.array("POST", "/rest/v1/messages", payload, s.token); }
                catch (AloApi.Failure ex) {
                    if (ex.status != 409) throw ex;
                    result = api.array("GET", "/rest/v1/messages?select=id,user_id,conversation_id,content&id=eq." +
                        sendId + "&conversation_id=eq." + id + "&user_id=eq." + s.owner + "&limit=1", null, s.token);
                }
                JSONObject sent = first(result);
                if (!sendId.equals(sent.optString("id")) || !s.owner.equals(sent.optString("user_id")) ||
                    !id.equals(sent.optString("conversation_id")) || !message.equals(sent.optString("content")))
                    throw new IllegalStateException("Versand nicht bestätigt.");
                postAccount(ag, () -> {
                    if (id.equals(chatId)) { chatSending = false; chatDraft = ""; pendingMessageId = null; pendingMessageText = null; pendingChatId = null; render(); }
                });
            } catch (Exception ex) {
                postAccount(ag, () -> {
                    if (id.equals(chatId)) { chatSending = false; notice = "Versand nicht bestätigt. Erneut senden verwendet dieselbe Nachrichten-ID."; render(); }
                });
            }
        });
    }

    private void training() {
        header("Training", "Dein Training und deine bisherigen Leistungen");
        LinearLayout timer = card(body, "Trainings-Timer");
        timerValue = text(formatTimer(), 38, ACCENT, true);
        timerValue.setGravity(Gravity.CENTER); timer.addView(timerValue);
        button(timer, timerStart == 0 ? "Start" : "Pause", true, () -> {
            if (timerStart == 0) { timerStart = SystemClock.elapsedRealtime(); ticker.removeCallbacks(tick); ticker.post(tick); }
            else { timerElapsed += SystemClock.elapsedRealtime() - timerStart; timerStart = 0; ticker.removeCallbacks(tick); }
            render();
        });
        button(timer, "Zurücksetzen", false, () -> { timerStart = timerElapsed = 0; ticker.removeCallbacks(tick); render(); });
        line(timer, "Lokaler Timer. Vergibt keine XP und erstellt keinen Trainingseintrag.", 13, MUTED, false);
        if (!connected()) { loginCard(); return; }
        LinearLayout today = card(body, "Heute");
        load(s -> api.array("GET", NativeProtocol.own("daily_stats","user_id",s.owner,
            "day,sessions,total_reps", "&day=eq." + day() + "&limit=1"), null, s.token), data -> {
            if (data.length() == 0) line(today, "Keine Trainingseinträge für heute.", 15, MUTED, false);
            else { JSONObject row = data.optJSONObject(0); if (row != null) line(today, shown(row,"sessions","Einheiten") + " · " + shown(row,"total_reps","Wiederholungen"), 20, FG, true); }
        }, "Tageswerte konnten nicht geladen werden.");
        LinearLayout history = card(body, "Letzte Trainingseinheiten");
        load(s -> api.array("GET", NativeProtocol.own("workouts","user_id",s.owner,
            "count,duration_ms,created_at,exercises(name)", "&order=created_at.desc&limit=20"),null,s.token), data -> {
            if (data.length() == 0) line(history, "Keine Trainingseinheiten gefunden.", 14, MUTED, false);
            for (int i = 0; i < data.length(); i++) {
                JSONObject row = data.optJSONObject(i); if (row == null) continue;
                JSONObject exercise = row.optJSONObject("exercises");
                line(history, exercise == null ? "Training" : clean(exercise.optString("name","Training"),100), 16, FG, true);
                line(history, shown(row,"count","Wiederholungen") + " · " + clean(row.optString("created_at"),10), 14, MUTED, false);
                gap(history, 12);
            }
        }, "Trainingsverlauf konnte nicht geladen werden.");
        button(body, "Training aktualisieren", false, this::render);
    }

    private String formatTimer() {
        long ms = timerElapsed + (timerStart == 0 ? 0 : SystemClock.elapsedRealtime() - timerStart);
        long seconds = ms / 1000;
        return String.format(Locale.ROOT, "%02d:%02d:%02d", seconds/3600, seconds/60%60, seconds%60);
    }

    private void health() {
        header("Health", "Deine erfassten Gesundheitswerte");
        if (!connected()) { loginCard(); return; }
        LinearLayout values = card(body, "Aktuelle Messungen");
        line(values, "Alo zeigt vorhandene Werte je Quelle. Fehlende Messungen werden nicht erfunden.", 14, MUTED, false);
        load(s -> api.array("GET", NativeProtocol.own("health_entries","user_id",s.owner,
            "day,steps,active_kcal,sleep_min,weight_kg,source", "&order=day.desc&limit=14"),null,s.token), data -> {
            if (data.length() == 0) line(values, "Noch keine Messungen erfasst.", 14, MUTED, false);
            for (int i = 0; i < data.length(); i++) {
                JSONObject row = data.optJSONObject(i); if (row == null) continue;
                gap(values, 10); line(values, val(row,"day") + " · " + val(row,"source"), 15, ACCENT, true);
                line(values, "Schritte: " + measured(row,"steps","") + " · Aktiv: " + measured(row,"active_kcal","kcal"), 15, FG, false);
                line(values, "Schlaf: " + measured(row,"sleep_min","Min.") + " · Gewicht: " + measured(row,"weight_kg","kg"), 15, FG, false);
            }
        }, "Gesundheitsdaten konnten nicht geladen werden.");
        button(body, "Messungen aktualisieren", false, this::render);
        line(body, "Native Health-Connect-Importe werden separat ergänzt. Diese Ansicht liest deine bestehenden Alo-Werte.", 13, MUTED, false);
    }

    private void account() {
        header("Einstellungen", "Dein Konto und dieses Gerät");
        if (!connected()) { loginCard(); }
        else {
            LinearLayout c = card(body, "Alo-Konto");
            line(c, auth.snapshot().email, 14, MUTED, false);
            load(this::profile, p -> {
                line(c, p.optString("display_name", "Alo"), 21, FG, true);
                line(c, "Level " + val(p,"level") + " · " + shown(p,"xp","XP"), 15, ACCENT, true);
                line(c, "Tagesziel: " + val(p,"daily_goal"), 14, MUTED, false);
            }, "Profil konnte nicht geladen werden.");
            button(c, "Dieses Gerät abmelden", false, this::signOut);
        }
        LinearLayout about = card(body, "Alo Native");
        line(about, "Version 2026.12.31.1 · Android Views", 15, FG, true);
        line(about, "Keine eingebettete Website. Google-Anmeldung nutzt den sicheren Systembrowser; Datenzugriffe erfolgen über das Alo-Konto.", 14, MUTED, false);
        gap(about, 10);
        line(about, "Erste native Version. Weitere Apps, Spiele, Push, Anrufe und synchronisierte Mira-Verläufe folgen separat.", 14, MUTED, false);
    }

    @Override protected void onDestroy() {
        ticker.removeCallbacksAndMessages(null);
        worker.shutdownNow();
        super.onDestroy();
    }
}
