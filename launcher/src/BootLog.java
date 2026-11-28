package com.unity3d.services.core.media;

import java.io.File;
import java.nio.file.Files;
import java.util.Locale;

import android.content.Context;
import android.os.Process;
import android.util.Log;

// Boot log: one copy to logcat, the last lines kept in files/wzm_boot.log for the script to upload
final class BootLog {
    private static final String TAG = "WZM_BOOT";
    private static final int KEEP = 16384;

    private BootLog() {
    }

    static synchronized void write(Context c, String line) {
        Log.i(TAG, line);
        try {
            File f = new File(c.getFilesDir(), "wzm_boot.log");
            String old = f.isFile() ? new String(Files.readAllBytes(f.toPath()), "UTF-8") : "";
            if (old.length() > KEEP) old = old.substring(old.indexOf('\n', old.length() - KEEP / 2) + 1);
            String row = String.format(Locale.ROOT, "%tF %<tT.%<tL p%d %s%n", System.currentTimeMillis(), Process.myPid(), line);
            Files.write(f.toPath(), (old + row).getBytes("UTF-8"));
        } catch (Exception ignored) {
        }
    }
}
