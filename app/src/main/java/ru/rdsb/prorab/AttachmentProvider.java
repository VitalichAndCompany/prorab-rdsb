package ru.rdsb.prorab;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.UUID;
public final class AttachmentProvider extends ContentProvider {
    @Override public boolean onCreate(){return true;}
    private File file(Uri uri) {
        String id=uri.getLastPathSegment();
        if(id==null||!UUID.fromString(id).toString().equals(id))throw new IllegalArgumentException("Invalid attachment");
        return new File(new File(getContext().getFilesDir(),"attachments"),id);
    }
    @Override public String getType(Uri uri){String m=uri.getQueryParameter("mime");return m==null?"application/octet-stream":m;}
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String sort){
        File f=file(uri);String[] cols=projection!=null?projection:new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor c=new MatrixCursor(cols);Object[] row=new Object[cols.length];
        for(int i=0;i<cols.length;i++)if(OpenableColumns.DISPLAY_NAME.equals(cols[i]))row[i]=uri.getQueryParameter("name");else if(OpenableColumns.SIZE.equals(cols[i]))row[i]=f.length();
        c.addRow(row);return c;
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        if(!"r".equals(mode))throw new FileNotFoundException("Read only");
        return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
