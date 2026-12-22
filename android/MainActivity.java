package io.github.mmanassesmc.stgeorgeneanes;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintManager;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;

import org.json.JSONObject;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int OPEN = 1, SAVE = 2;
    // Newer versions of the editor are published next to the website. The
    // app downloads them in the background and uses them from the next
    // launch, so it stays current without installing a new APK.
    private static final String UPDATE_URL =
        "https://m-manasses-m-c.github.io/st-george-neanes/app-bundle.json";
    // Raised when the native shell gains features a newer editor relies on.
    private static final int SHELL_VERSION = 3;
    private WebView editor;
    // Folder of the downloaded editor in use, or null for the built-in one.
    private File webRoot;
    private File pendingMarker;
    private ValueCallback<Uri[]> selection;
    private String pendingData;
    private boolean printing;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    public void onCreate(Bundle state) {
        super.onCreate(state);
        webRoot = chooseWebRoot();
        editor = new WebView(this);
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(editor);
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            // Dark clock and icons, since the bars are drawn on white.
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(light, light);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings settings = editor.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        // Larger system text would otherwise grow inside boxes that do not,
        // the score included. The editor reads fontScale() and scales itself.
        settings.setTextZoom(100);
        editor.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())
                        && !HOST.equals(uri.getHost())) {
                    Intent link = new Intent(Intent.ACTION_VIEW, uri);
                    if (link.resolveActivity(getPackageManager()) != null) startActivity(link);
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if (HOST.equals(uri.getHost()) && "https".equals(uri.getScheme())
                        && path != null && !path.contains("..") && path.startsWith("/")) {
                    String name = path.equals("/") ? "index.html" : path.substring(1);
                    String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
                    String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                    if (ext.equals("js") || ext.equals("mjs")) mime = "text/javascript";
                    if (ext.equals("wasm")) mime = "application/wasm";
                    if (ext.equals("css")) mime = "text/css";
                    if (ext.equals("html")) mime = "text/html";
                    try {
                        return new WebResourceResponse(mime == null ? "application/octet-stream" : mime,
                            null, openWebFile(name));
                    } catch (IOException ignored) {
                        // Missing assets have no network fallback.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        editor.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (selection != null) selection.onReceiveValue(null);
                selection = callback;
                String accepted = String.join(",", params.getAcceptTypes());
                String type = accepted.contains("pdf") ? "application/pdf"
                    : accepted.contains("image") ? "image/*" : "*/*";
                startActivityForResult(documentIntent(Intent.ACTION_OPEN_DOCUMENT, type), OPEN);
                return true;
            }
        });
        editor.addJavascriptInterface(new Documents(), "AndroidDocuments");
        editor.loadUrl("https://" + HOST + "/");
        new Thread(this::checkForUpdate).start();
    }

    private File updatesDir() {
        return new File(getFilesDir(), "web");
    }

    private static String readText(File file) {
        try (InputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return out.toString("UTF-8").trim();
        } catch (IOException error) {
            return null;
        }
    }

    private static void writeText(File file, String text) throws IOException {
        File temp = new File(file.getPath() + ".tmp");
        try (OutputStream out = new FileOutputStream(temp)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
        if (!temp.renameTo(file)) throw new IOException("rename " + file);
    }

    private static void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        file.delete();
    }

    // Uses the downloaded editor if one is ready. A version that was started
    // but never reported that it loaded is set aside, and the built-in
    // editor is used instead, so a broken download cannot lock the app.
    private File chooseWebRoot() {
        File dir = updatesDir();
        String current = readText(new File(dir, "current"));
        if (current == null || !current.matches("[0-9]+")) return null;
        File root = new File(dir, current);
        File marker = new File(dir, "starting-" + current);
        if (marker.exists()) {
            marker.delete();
            new File(dir, "current").delete();
            try {
                writeText(new File(dir, "rejected"), current);
            } catch (IOException ignored) {
                // Nothing more to do; the built-in editor is used.
            }
            return null;
        }
        if (!new File(root, "index.html").isFile()) return null;
        // An APK installed later may carry a newer editor than the download.
        long bundled = 0;
        try {
            bundled = bundleVersion(getAssets().open("app-version.json"));
        } catch (IOException ignored) {
            // No version recorded: prefer the download.
        }
        if (Long.parseLong(current) <= bundled) return null;
        try {
            writeText(marker, current);
            pendingMarker = marker;
        } catch (IOException ignored) {
            return null;
        }
        return root;
    }

    private InputStream openWebFile(String name) throws IOException {
        if (webRoot == null) return getAssets().open(name);
        File file = new File(webRoot, name).getCanonicalFile();
        if (!file.getPath().startsWith(webRoot.getCanonicalPath() + File.separator)) {
            throw new FileNotFoundException(name);
        }
        return new FileInputStream(file);
    }

    private long bundleVersion(InputStream in) {
        try (InputStream stream = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            for (int n; (n = stream.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new JSONObject(out.toString("UTF-8")).getLong("version");
        } catch (Exception error) {
            return 0;
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte b : bytes) text.append(String.format(Locale.ROOT, "%02x", b));
        return text.toString();
    }

    private void checkForUpdate() {
        HttpURLConnection connection = null;
        try {
            long installed = Math.max(
                bundleVersion(getAssets().open("app-version.json")),
                webRoot == null ? 0 : bundleVersion(new FileInputStream(new File(webRoot, "app-version.json"))));
            connection = (HttpURLConnection) new URL(UPDATE_URL).openConnection();
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(15000);
            connection.setUseCaches(false);
            if (connection.getResponseCode() != 200) return;
            JSONObject info;
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[4096];
                for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
                info = new JSONObject(out.toString("UTF-8"));
            }
            connection.disconnect();
            connection = null;
            long version = info.getLong("version");
            String expectedHash = info.getString("sha256").toLowerCase(Locale.ROOT);
            File dir = updatesDir();
            if (version <= installed || info.optInt("minShell", 1) > SHELL_VERSION
                    || String.valueOf(version).equals(readText(new File(dir, "rejected")))) {
                return;
            }
            File target = new File(dir, String.valueOf(version));
            if (!new File(target, "index.html").isFile()) {
                download(new URL(new URL(UPDATE_URL), info.getString("url")), expectedHash, target);
            }
            writeText(new File(dir, "current"), String.valueOf(version));
            // Keep only the new version and the one running now.
            File[] old = dir.listFiles();
            if (old != null) for (File file : old) {
                if (file.isDirectory() && !file.equals(target) && !file.equals(webRoot)) deleteTree(file);
            }
            runOnUiThread(() -> {
                if (!isDestroyed()) editor.evaluateJavascript(
                    "window.dispatchEvent(new Event('android-update-ready'))", null);
            });
        } catch (Exception ignored) {
            // Offline or unreachable: try again on the next launch.
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void download(URL url, String expectedHash, File target) throws Exception {
        File dir = updatesDir();
        dir.mkdirs();
        File zip = new File(dir, "download.zip");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(zip)) {
            if (connection.getResponseCode() != 200) throw new IOException("download");
            byte[] buffer = new byte[65536];
            for (int n; (n = in.read(buffer)) > 0; ) {
                digest.update(buffer, 0, n);
                out.write(buffer, 0, n);
            }
        } finally {
            connection.disconnect();
        }
        if (!hex(digest.digest()).equals(expectedHash)) {
            zip.delete();
            throw new IOException("checksum");
        }
        File staging = new File(dir, target.getName() + ".partial");
        deleteTree(staging);
        staging.mkdirs();
        String base = staging.getCanonicalPath() + File.separator;
        try (ZipInputStream in = new ZipInputStream(new FileInputStream(zip))) {
            byte[] buffer = new byte[65536];
            for (ZipEntry entry; (entry = in.getNextEntry()) != null; ) {
                File file = new File(staging, entry.getName()).getCanonicalFile();
                if (!file.getPath().startsWith(base)) throw new IOException("entry " + entry.getName());
                if (entry.isDirectory()) {
                    file.mkdirs();
                    continue;
                }
                file.getParentFile().mkdirs();
                try (OutputStream out = new FileOutputStream(file)) {
                    for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
                }
            }
        } finally {
            zip.delete();
        }
        if (!new File(staging, "index.html").isFile() || !staging.renameTo(target)) {
            deleteTree(staging);
            throw new IOException("bundle");
        }
    }

    private Intent documentIntent(String action, String type) {
        return new Intent(action).addCategory(Intent.CATEGORY_OPENABLE).setType(type);
    }

    // Only the editor runs in this WebView. No storage permissions,
    // filesystem paths or arbitrary URIs are exposed to it.
    public final class Documents {
        // The editor calls this once it has started, which confirms that a
        // downloaded version works.
        @JavascriptInterface
        public void ready() {
            if (pendingMarker != null) pendingMarker.delete();
        }

        @JavascriptInterface
        public float fontScale() {
            return getResources().getConfiguration().fontScale;
        }

        // Switches to a downloaded version now instead of at next launch.
        @JavascriptInterface
        public void restart() {
            runOnUiThread(() -> {
                webRoot = chooseWebRoot();
                editor.loadUrl("https://" + HOST + "/");
            });
        }

        @JavascriptInterface
        public void save(String name, String mime, String data) {
            runOnUiThread(() -> {
                if (pendingData != null) return;
                pendingData = data;
                Intent intent = documentIntent(Intent.ACTION_CREATE_DOCUMENT, mime);
                intent.putExtra(Intent.EXTRA_TITLE, new File(name).getName());
                startActivityForResult(intent, SAVE);
            });
        }

        // Offers a file to other apps, such as WhatsApp or email. Only the
        // app the user picks can read it, through SharedFiles.
        @JavascriptInterface
        public void share(String name, String mime, String data) {
            String title = new File(name).getName();
            new Thread(() -> {
                try {
                    File dir = SharedFiles.folder(MainActivity.this);
                    deleteTree(dir);
                    dir.mkdirs();
                    File file = new File(dir, title);
                    try (OutputStream out = new FileOutputStream(file)) {
                        out.write(Base64.decode(data, Base64.DEFAULT));
                    }
                    Uri uri = SharedFiles.uriFor(MainActivity.this, title);
                    Intent send = new Intent(Intent.ACTION_SEND).setType(mime)
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .putExtra(Intent.EXTRA_SUBJECT, title)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    send.setClipData(ClipData.newUri(getContentResolver(), title, uri));
                    runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
                } catch (IOException | RuntimeException error) {
                    Log.e("StGeorgeNeanes", "share", error);
                }
            }).start();
        }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            int flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(flag);
                else getWindow().clearFlags(flag);
            });
        }

        // Hides the clock and navigation bars. A swipe from the edge shows
        // them for a moment.
        @JavascriptInterface
        public void fullScreen(boolean on) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController bars = getWindow().getInsetsController();
                    bars.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    if (on) bars.hide(WindowInsets.Type.systemBars());
                    else bars.show(WindowInsets.Type.systemBars());
                } else {
                    getWindow().getDecorView().setSystemUiVisibility(on
                        ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        : View.SYSTEM_UI_FLAG_VISIBLE);
                }
            });
        }

        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> {
                String title = getString(editor.getContext().getApplicationInfo().labelRes);
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                printing = true;
                manager.print(title, editor.createPrintDocumentAdapter(title), null);
            });
        }
    }

    // The editor closes whatever is open and cancels the event. When nothing
    // is left to close, back leaves the app as usual.
    @Override
    public void onBackPressed() {
        editor.evaluateJavascript(
            "window.dispatchEvent(new Event('android-back', {cancelable:true}))",
            left -> {
                if (!"false".equals(left)) MainActivity.super.onBackPressed();
            });
    }

    @Override
    public void onResume() {
        super.onResume();
        if (printing) {
            printing = false;
            editor.evaluateJavascript("window.dispatchEvent(new Event('afterprint'))", null);
        }
    }

    private void finishSave(String status) {
        pendingData = null;
        editor.evaluateJavascript("window.dispatchEvent(new CustomEvent('android-save', {detail:'"
            + status + "'}))", null);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent intent) {
        super.onActivityResult(code, result, intent);
        Uri uri = result == RESULT_OK && intent != null ? intent.getData() : null;
        if (code == OPEN && selection != null) {
            selection.onReceiveValue(uri == null ? null : new Uri[]{uri});
            selection = null;
        } else if (code == SAVE && pendingData != null) {
            if (uri == null) {
                finishSave("cancel");
                return;
            }
            String data = pendingData;
            new Thread(() -> {
                try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                    if (stream == null) throw new IOException();
                    stream.write(Base64.decode(data, Base64.DEFAULT));
                } catch (IOException | RuntimeException error) {
                    runOnUiThread(() -> finishSave("error"));
                    return;
                }
                runOnUiThread(() -> finishSave("saved"));
            }).start();
        }
    }

    @Override
    protected void onDestroy() {
        editor.destroy();
        super.onDestroy();
    }
}
