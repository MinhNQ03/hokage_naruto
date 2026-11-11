package org.cocos2dx.javascript;

/**
 * J143 — cầu nối clipboard cho engine native cocos2d-x (JSB chỉ gọi được lớp Java có sẵn trong APK).
 *
 * CHỈ dùng reflection, KHÔNG import android.*: biên dịch được bằng javac + d8 trên máy không có android.jar.
 * Mọi lỗi đều bị nuốt — thiếu quyền/lớp/looper thì game vẫn chạy, chỉ là không sao chép được.
 */
public final class ClipHelper {

    private ClipHelper() {}

    /** Có lớp này trong APK ⇒ client hiện nút "Sao chép nội dung". */
    public static boolean ok() {
        return true;
    }

    /** Chép nội dung chuyển khoản vào clipboard hệ thống, chạy trên main thread như Android yêu cầu. */
    public static void copy(final String s) {
        final String text = (s == null) ? "" : s;
        try {
            Class<?> activityThread = Class.forName("android.app.ActivityThread");
            Object app = activityThread.getMethod("currentApplication").invoke(null);
            if (app == null) return;

            Class<?> looperCls = Class.forName("android.os.Looper");
            Object mainLooper = looperCls.getMethod("getMainLooper").invoke(null);
            Class<?> handlerCls = Class.forName("android.os.Handler");
            Object handler = handlerCls.getConstructor(looperCls).newInstance(mainLooper);

            Runnable task = new CopyTask(app, text);
            handlerCls.getMethod("post", Runnable.class).invoke(handler, task);
        } catch (Throwable ignored) {
            // không crash game: máy không cho sao chép thì người chơi chép tay
        }
    }

    private static final class CopyTask implements Runnable {
        private final Object app;
        private final String text;

        CopyTask(Object app, String text) {
            this.app = app;
            this.text = text;
        }

        public void run() {
            try {
                Object cm = app.getClass().getMethod("getSystemService", String.class)
                        .invoke(app, "clipboard");
                if (cm == null) return;

                Class<?> clipDataCls = Class.forName("android.content.ClipData");
                Object clip = clipDataCls
                        .getMethod("newPlainText", CharSequence.class, CharSequence.class)
                        .invoke(null, "nap", text);

                cm.getClass().getMethod("setPrimaryClip", clipDataCls).invoke(cm, clip);
            } catch (Throwable ignored) {
                // im lặng, xem copy()
            }
        }
    }
}
