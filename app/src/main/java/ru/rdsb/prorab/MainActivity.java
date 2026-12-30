package ru.rdsb.prorab;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.OutputStream;
import java.io.InputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import android.database.Cursor;
import android.provider.OpenableColumns;
import org.json.JSONObject;
import java.util.UUID;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final int EXPORT = 10, IMPORT = 11, ATTACH = 12, EXPORT_ATTACHMENT = 13;
    private String pendingDocId, pendingAttachmentId;
    private static final long MAX_ATTACHMENT = 50L * 1024 * 1024;
    private WebView web;
    private String pendingExport;
    private ValueCallback<Uri[]> fileCallback;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);
        web.getSettings().setAllowFileAccessFromFileURLs(false);
        web.getSettings().setAllowUniversalAccessFromFileURLs(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.addJavascriptInterface(new NativeBridge(), "AndroidApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w, String url) {
                return !HOME.equals(url);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(i, IMPORT); }
                catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback = null; }
                return true;
            }
        });
        web.loadUrl(HOME);
    }

    private final class NativeBridge {
        @JavascriptInterface public void exportFile(String name, String data, String type) {
            runOnUiThread(() -> {
                if (pendingExport != null) return;
                pendingExport = data;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(type.startsWith("text/csv") ? "text/csv" : "application/json");
                i.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, EXPORT); }
                catch (Exception e) { pendingExport = null; toast("Не удалось открыть сохранение"); }
            });
        }
        @JavascriptInterface public void pickAttachment(String documentId) {
            runOnUiThread(() -> {
                if (pendingDocId != null) return;
                pendingDocId = documentId;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(i, ATTACH); }
                catch (Exception e) { pendingDocId = null; toast("Не удалось открыть файлы"); }
            });
        }
        @JavascriptInterface public void openAttachment(String id, String name, String mime) {
            runOnUiThread(() -> {
                try {
                    File f = attachment(id);
                    if (!f.isFile()) { toast("Файл отсутствует на этом устройстве"); return; }
                    Uri uri = new Uri.Builder().scheme("content").authority(getPackageName()+".attachments")
                        .appendPath(id).appendQueryParameter("name", name).appendQueryParameter("mime", mime).build();
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, mime); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(i);
                } catch (Exception e) { toast("Нет приложения для просмотра. Сохраните копию."); }
            });
        }
        @JavascriptInterface public void exportAttachment(String id, String name, String mime) {
            runOnUiThread(() -> {
                try {
                    if (!attachment(id).isFile()) { toast("Файл отсутствует"); return; }
                    pendingAttachmentId = id;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE); i.setType(mime);
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(i, EXPORT_ATTACHMENT);
                } catch (Exception e) { pendingAttachmentId = null; toast("Не удалось сохранить копию"); }
            });
        }
        @JavascriptInterface public void printShift() {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                if (pm != null) pm.print("Сменное задание РДСБ", web.createPrintDocumentAdapter("Сменное задание РДСБ"), null);
            });
        }
    }

    private File attachment(String id) {
        UUID.fromString(id); // Only UUIDs may address the private attachment directory.
        File dir = new File(getFilesDir(), "attachments");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, id);
    }
    private void importAttachment(String docId, Uri uri) {
        String id = UUID.randomUUID().toString();
        File file = attachment(id);
        try {
            String name = "Документ";
            try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if(c!=null && c.moveToFirst() && c.getString(0)!=null) name=c.getString(0);
            }
            String mime = getContentResolver().getType(uri);
            if(mime==null) mime="application/octet-stream";
            long total=0;
            try(InputStream in=getContentResolver().openInputStream(uri); OutputStream out=new FileOutputStream(file)){
                if(in==null)throw new IllegalStateException("File unavailable");
                byte[] buf=new byte[65536];int n;
                while((n=in.read(buf))!=-1){total+=n;if(total>MAX_ATTACHMENT)throw new IllegalArgumentException("File too big");out.write(buf,0,n);}
            }
            JSONObject a=new JSONObject();a.put("id",id);a.put("name",name);a.put("mime",mime);a.put("size",total);
            String js="window.rdsbAttachmentAdded && window.rdsbAttachmentAdded("+JSONObject.quote(docId)+","+a.toString()+")";
            runOnUiThread(()->web.evaluateJavascript(js,null));
        }catch(Exception e){file.delete();runOnUiThread(()->toast("Не удалось прикрепить файл (лимит 50 МБ)"));}
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == ATTACH) {
            String docId=pendingDocId;pendingDocId=null;
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null&&docId!=null){
                Uri uri=data.getData();new Thread(()->importAttachment(docId,uri)).start();
            }
        } else if (requestCode == EXPORT_ATTACHMENT) {
            String id=pendingAttachmentId;pendingAttachmentId=null;
            if(resultCode!=RESULT_OK||data==null||data.getData()==null||id==null)return;
            Uri uri=data.getData();
            new Thread(()->{
                try(InputStream in=new FileInputStream(attachment(id));OutputStream out=getContentResolver().openOutputStream(uri)){
                    if(out==null)throw new IllegalStateException("Output not available");
                    byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);
                    runOnUiThread(()->toast("Копия сохранена"));
                }catch(Exception e){runOnUiThread(()->toast("Ошибка сохранения"));}
            }).start();
        } else if (requestCode == EXPORT) {
            String content = pendingExport;
            pendingExport = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || content == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new IllegalStateException("Output not available");
                out.write(content.getBytes(StandardCharsets.UTF_8));
                toast("Файл сохранён");
            } catch (Exception e) { toast("Ошибка сохранения файла"); }
        } else if (requestCode == IMPORT && fileCallback != null) {
            fileCallback.onReceiveValue(resultCode == RESULT_OK && data != null && data.getData() != null
                    ? new Uri[]{data.getData()} : null);
            fileCallback = null;
        }
    }
    private void toast(String text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }
    @Override public void onBackPressed() {
        web.evaluateJavascript("document.querySelector('#home').classList.contains('hide') ? (changeTab('home'), true) : false", result -> {
            if (!"true".equals(result)) super.onBackPressed();
        });
    }
}
