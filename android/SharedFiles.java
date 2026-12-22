package io.github.mmanassesmc.stgeorgeneanes;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.Locale;

// Lets the app the user shares to read the shared file, and nothing else.
// It is not exported: access is granted per file when sharing.
public final class SharedFiles extends ContentProvider {
    static File folder(Context context) {
        return new File(context.getCacheDir(), "shared");
    }

    static Uri uriFor(Context context, String name) {
        return new Uri.Builder().scheme("content")
            .authority(context.getPackageName() + ".shared").appendPath(name).build();
    }

    private File find(Uri uri) throws FileNotFoundException {
        String name = uri.getLastPathSegment();
        File folder = folder(getContext());
        try {
            File file = new File(folder, name == null ? "" : name).getCanonicalFile();
            if (file.isFile() && file.getParentFile().equals(folder.getCanonicalFile())) return file;
        } catch (IOException ignored) {
            // Reported as missing below.
        }
        throw new FileNotFoundException(String.valueOf(uri));
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new SecurityException("read only");
        return ParcelFileDescriptor.open(find(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        String[] columns = projection != null ? projection
            : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns, 1);
        try {
            File file = find(uri);
            MatrixCursor.RowBuilder row = cursor.newRow();
            for (String column : columns) {
                row.add(OpenableColumns.DISPLAY_NAME.equals(column) ? file.getName()
                    : OpenableColumns.SIZE.equals(column) ? (Object) file.length() : null);
            }
        } catch (FileNotFoundException ignored) {
            // An empty result means there is no such file.
        }
        return cursor;
    }

    @Override
    public String getType(Uri uri) {
        String name = String.valueOf(uri.getLastPathSegment());
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(
            name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
        return type == null ? "application/octet-stream" : type;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }
}
