package io.github.mmanassesmc.stgeorgeneanes;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintManager;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.*;

import java.io.*;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int OPEN = 1, SAVE = 2;
    private WebView editor;
    private ValueCallback<Uri[]> selection;
    private String pendingData;
    private boolean printing;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    public void onCreate(Bundle state) {
        super.onCreate(state);
        editor = new WebView(this);
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(editor);
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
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
                            null, getAssets().open(name));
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
    }

    private Intent documentIntent(String action, String type) {
        return new Intent(action).addCategory(Intent.CATEGORY_OPENABLE).setType(type);
    }

    // Only the bundled editor runs in this WebView. No storage permissions,
    // network permission, filesystem paths or arbitrary URIs are exposed.
    public final class Documents {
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
