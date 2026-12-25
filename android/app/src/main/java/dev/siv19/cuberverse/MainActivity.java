package dev.siv19.cuberverse;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;

/**
 * Shows the exported site from the APK's assets.
 *
 * Pages are answered under a made-up https address instead of file:// because
 * the solver's module workers and the camera only work on a secure origin. No
 * request to that address ever reaches the network.
 */
public class MainActivity extends Activity {
    private static final String HOST = "app.cuberverse.invalid";
    private static final String ORIGIN = "https://" + HOST;
    private static final int CAMERA_REQUEST = 1;

    /** Closes an open dialog, dropdown or menu; returns false if there was none. */
    private static final String CLOSE_OVERLAY_JS =
            "(function(){"
                    + "if(!document.querySelector('[role=dialog],[role=alertdialog],[role=listbox],#mobile-menu'))return false;"
                    + "(document.activeElement||document.body).dispatchEvent("
                    + "new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));"
                    + "return true})()";

    /** Static so that it survives the restart it guards against. */
    private static long lastRestart;

    private WebView webView;
    private PermissionRequest pendingCameraRequest;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(getColor(R.color.background));
        FrameLayout root = new FrameLayout(this);
        root.addView(webView);
        keepClearOfSystemBars(root);
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // solves and progress live here
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false); // camera preview

        webView.addJavascriptInterface(new Bridge(), "CuberVerseAndroid");
        webView.setWebViewClient(new SiteClient());
        webView.setWebChromeClient(new CameraClient());

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(ORIGIN + "/");
        }
    }

    /** Android 15 draws apps behind the status bar, so pad the page away from it. */
    private static void keepClearOfSystemBars(View root) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        webView.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation") // the replacement needs Android 13
    public void onBackPressed() {
        webView.evaluateJavascript(CLOSE_OVERLAY_JS, closed -> {
            if ("true".equals(closed)) return;
            if (webView.canGoBack()) webView.goBack();
            else finish();
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        if (requestCode != CAMERA_REQUEST || pendingCameraRequest == null) return;
        PermissionRequest request = pendingCameraRequest;
        pendingCameraRequest = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            request.deny();
        }
    }

    private static String mimeTypeFor(String extension) {
        switch (extension) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "txt": return "text/plain";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "woff2": return "font/woff2";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }

    private WebResourceResponse serveAsset(String urlPath) {
        String path = urlPath.endsWith("/") ? urlPath + "index.html" : urlPath;
        String extension = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String mimeType = mimeTypeFor(extension);
        boolean isText = mimeType.startsWith("text/") || mimeType.endsWith("json");
        try {
            InputStream body = getAssets().open("web" + path);
            return new WebResourceResponse(mimeType, isText ? "utf-8" : null, body);
        } catch (IOException missing) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private class SiteClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            return HOST.equals(url.getHost()) ? serveAsset(url.getPath()) : null;
        }

        /**
         * Android may kill the page's process to free memory. Unhandled, that
         * closes the whole app, so start the screen again; solves are saved.
         */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            long now = SystemClock.elapsedRealtime();
            boolean keepsFailing = lastRestart != 0 && now - lastRestart < 30_000;
            lastRestart = now;
            if (keepsFailing) finish();
            else recreate();
            return true;
        }

        /** Links to other sites open in the phone's browser. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) return false;
            if ("https".equals(url.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException noBrowser) {
                    // Nothing on this phone can open it; stay on the page.
                }
            }
            return true;
        }
    }

    private class CameraClient extends WebChromeClient {
        /** Without this, the preview shows a big grey play icon until the camera starts. */
        @Override
        public Bitmap getDefaultVideoPoster() {
            return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean wantsCamera = Arrays.asList(request.getResources())
                    .contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
            if (!wantsCamera || !HOST.equals(request.getOrigin().getHost())) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pendingCameraRequest = request;
                requestPermissions(new String[] {Manifest.permission.CAMERA}, CAMERA_REQUEST);
            }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (request.equals(pendingCameraRequest)) pendingCameraRequest = null;
        }
    }

    /** Called from the site (lib/keep-awake.ts). Only our own pages load in this WebView. */
    private class Bridge {
        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }
}
