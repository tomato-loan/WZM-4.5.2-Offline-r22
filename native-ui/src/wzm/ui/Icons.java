package wzm.ui;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;

import java.util.HashMap;
import java.util.Map;

// Line icons on a 24 grid. Commands: M L C Q Z and O (circle: cx cy r)
final class Icons {
    private static final Map<String, String> D = new HashMap<>();

    static {
        D.put("gun", "M4.5 8 L17.5 8 L17.5 11.5 L4.5 11.5 Z M17.5 9.5 L21.5 9.5 M4.5 8.5 L2 9 L2 14 L4.5 11.5 M7.5 11.5 L6.5 17 L9 17 L10 11.5 M12 11.5 L13 16.5 L15.5 16.5 L14.5 11.5 M8.5 8 L8.5 6 L13.5 6 L13.5 8");
        D.put("back", "M14.5 5.5 L8 12 L14.5 18.5");
        D.put("next", "M9.5 5.5 L16 12 L9.5 18.5");
        D.put("close", "M6 6 L18 18 M18 6 L6 18");
        D.put("heart", "M12 20 C8 17.5 4.5 14.5 4.5 10.2 C4.5 7.5 6.5 5.8 8.6 5.8 C10.2 5.8 11.3 6.7 12 7.8 C12.7 6.7 13.8 5.8 15.4 5.8 C17.5 5.8 19.5 7.5 19.5 10.2 C19.5 14.5 16 17.5 12 20 Z");
        D.put("comment", "M20 12 C20 16 16.4 19 12 19 C10.8 19 9.7 18.8 8.7 18.4 L4.5 19.5 L5.6 16 C4.7 14.9 4 13.5 4 12 C4 8 7.6 5 12 5 C16.4 5 20 8 20 12 Z");
        D.put("star", "M12 4 L14.4 9 L19.8 9.7 L15.8 13.4 L16.9 18.8 L12 16.1 L7.1 18.8 L8.2 13.4 L4.2 9.7 L9.6 9 Z");
        D.put("image", "M4.5 5.5 L19.5 5.5 L19.5 18.5 L4.5 18.5 Z M4.5 15.5 L8.5 11.5 L12 15 L14.5 12.5 L19.5 17.5 O15.5 9 1");
        D.put("send", "M4.5 12 L20 4.5 L16 20 L12 13.5 Z M12 13.5 L20 4.5");
        D.put("search", "O10.5 10.5 6 M15 15 L20 20");
        D.put("gear", "O12 12 3 M12 3.5 L12 6 M12 18 L12 20.5 M3.5 12 L6 12 M18 12 L20.5 12 M6 6 L7.8 7.8 M16.2 16.2 L18 18 M18 6 L16.2 7.8 M7.8 16.2 L6 18");
        D.put("mail", "M4 6.5 L20 6.5 L20 17.5 L4 17.5 Z M4.5 7 L12 13 L19.5 7");
        D.put("user", "O12 8.5 3.8 M4.5 20 C4.5 15.8 7.8 13.5 12 13.5 C16.2 13.5 19.5 15.8 19.5 20");
        D.put("users", "O9 8 3.3 M2.5 19.5 C2.5 15.5 5.4 13.3 9 13.3 C12.6 13.3 15.5 15.5 15.5 19.5 M15.5 4.8 C17.3 5.2 18.5 6.6 18.5 8.3 C18.5 10 17.3 11.4 15.5 11.8 M17.5 13.6 C20 14.3 21.5 16.5 21.5 19.5");
        D.put("plus", "M12 5 L12 19 M5 12 L19 12");
        D.put("more", "O6 12 0.6 O12 12 0.6 O18 12 0.6");
        D.put("trash", "M5 7 L19 7 M10 7 L10 5 L14 5 L14 7 M7 7 L8 19.5 L16 19.5 L17 7");
        D.put("refresh", "M19.5 12 C19.5 16.1 16.1 19.5 12 19.5 C7.9 19.5 4.5 16.1 4.5 12 C4.5 7.9 7.9 4.5 12 4.5 C14.2 4.5 16.1 5.4 17.5 6.9 M19.5 4.5 L19.5 8.5 L15.5 8.5");
        D.put("check", "M5 12.5 L9.5 17 L19 7.5");
        D.put("phone", "M8 3.5 L16 3.5 L16 20.5 L8 20.5 Z M11 17.5 L13 17.5");
        D.put("bug", "M8.5 8.5 C8.5 6.6 10.1 5 12 5 C13.9 5 15.5 6.6 15.5 8.5 M7 10 L17 10 L17 14.5 C17 17.3 14.8 19.5 12 19.5 C9.2 19.5 7 17.3 7 14.5 Z M12 10 L12 19.5 M4 12.5 L7 12.5 M17 12.5 L20 12.5 M4.5 18 L7.5 16.5 M19.5 18 L16.5 16.5");
        D.put("eye", "M2.8 12 C5 7.8 8.2 5.8 12 5.8 C15.8 5.8 19 7.8 21.2 12 C19 16.2 15.8 18.2 12 18.2 C8.2 18.2 5 16.2 2.8 12 Z O12 12 2.8");
        D.put("sliders", "M5 7 L19 7 M5 12 L19 12 M5 17 L19 17 O9 7 1.8 O15 12 1.8 O8 17 1.8");
        D.put("home", "M4.5 10.5 L12 4.5 L19.5 10.5 L19.5 19.5 L14.5 19.5 L14.5 14.5 L9.5 14.5 L9.5 19.5 L4.5 19.5 Z");
        D.put("heartline", "M4.5 12 L8 12 L10 7 L14 17 L16 12 L19.5 12");
        D.put("flag", "M6 20.5 L6 4.5 M6 5 L17.5 5 L15 8.5 L17.5 12 L6 12");
        D.put("block", "O12 12 7.5 M6.7 6.7 L17.3 17.3");
        D.put("edit", "M4.5 19.5 L5.5 15.5 L15.5 5.5 L18.5 8.5 L8.5 18.5 Z M13.5 7.5 L16.5 10.5");
        D.put("logout", "M14 4.5 L19 4.5 L19 19.5 L14 19.5 M10 8 L6 12 L10 16 M6 12 L15 12");
        D.put("pin", "M9 4.5 L15 4.5 M10 4.5 L10 10 L7 13.5 L17 13.5 L14 10 L14 4.5 M12 13.5 L12 20");
        D.put("bolt", "M13 3.5 L6 13.5 L11.5 13.5 L10.5 20.5 L18 10 L12.5 10 Z");
        D.put("wifi", "M4 9.5 C8.5 5.5 15.5 5.5 20 9.5 M7 12.8 C9.8 10.4 14.2 10.4 17 12.8 M10 16 C11.2 15 12.8 15 14 16 O12 18.8 0.4");
        D.put("clock", "O12 12 8 M12 7.5 L12 12 L15 14");
        D.put("doc", "M6.5 3.5 L13.5 3.5 L17.5 7.5 L17.5 20.5 L6.5 20.5 Z M13.5 3.5 L13.5 7.5 L17.5 7.5 M9 12 L15 12 M9 15.5 L15 15.5");
        D.put("translate", "M4 5.5 L13 5.5 M8.5 4 L8.5 5.5 M6 5.5 C6.6 8.5 8.6 11.1 11.5 12.5 M11 5.5 C10.3 8.8 7.8 11.7 4.5 13.3 M13 20 L16.5 11.5 L20 20 M14.2 17.2 L18.8 17.2");
        D.put("bell", "M6.5 16.5 L6.5 11 C6.5 8 8.9 5.5 12 5.5 C15.1 5.5 17.5 8 17.5 11 L17.5 16.5 L19 18.5 L5 18.5 Z M10 20.5 C10.4 21.4 11.1 21.8 12 21.8 C12.9 21.8 13.6 21.4 14 20.5");
        D.put("tv", "M5 8 L19 8 C19.8 8 20.5 8.7 20.5 9.5 L20.5 17.5 C20.5 18.3 19.8 19 19 19 L5 19 C4.2 19 3.5 18.3 3.5 17.5 L3.5 9.5 C3.5 8.7 4.2 8 5 8 Z M8 4.5 L10.5 8 M16 4.5 L13.5 8 M8.5 12.5 L8.5 14 M15.5 12.5 L15.5 14");
        D.put("smile", "O12 12 8.5 M8.5 14 C9.3 15.5 10.6 16.2 12 16.2 C13.4 16.2 14.7 15.5 15.5 14 O9 9.8 0.4 O15 9.8 0.4");
        D.put("coin", "O12 12 8 M12 7.5 L12 16.5 M14.8 9.4 C14.3 8.6 13.3 8.2 12 8.2 C10.4 8.2 9.3 9 9.3 10.1 C9.3 12.7 14.9 11.4 14.9 14.1 C14.9 15.2 13.7 16 12 16 C10.6 16 9.6 15.5 9.1 14.7");
        D.put("calendar", "M5 6.5 L19 6.5 L19 19.5 L5 19.5 Z M5 10.5 L19 10.5 M9 4.5 L9 7.5 M15 4.5 L15 7.5 M9.5 14.5 L11.3 16.3 L14.7 12.9");
        D.put("reply", "M10 7 L5 12 L10 17 M5.5 12 L14 12 C16.8 12 19 14.2 19 17 L19 18");
    }

    static Drawable get(String name, int color, float density) {
        return new Line(D.get(name), color, density);
    }

    static final class Line extends Drawable {
        private final Path path = new Path();
        private final Path scaled = new Path();
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private boolean filled;

        Line(String spec, int color, float density) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeJoin(Paint.Join.ROUND);
            paint.setColor(color);
            paint.setStrokeWidth(1.8f * density);
            if (spec != null) parse(spec);
        }

        void setFilled(boolean f) {
            filled = f;
            paint.setStyle(f ? Paint.Style.FILL_AND_STROKE : Paint.Style.STROKE);
            invalidateSelf();
        }

        void setColor(int c) {
            paint.setColor(c);
            invalidateSelf();
        }

        private void parse(String s) {
            String[] t = s.trim().split("\\s+");
            int i = 0;
            while (i < t.length) {
                String tok = t[i];
                char cmd = tok.charAt(0);
                String first = tok.substring(1);
                float[] a = new float[6];
                int need = cmd == 'M' || cmd == 'L' ? 2 : cmd == 'C' ? 6 : cmd == 'Q' ? 4 : cmd == 'O' ? 3 : 0;
                int got = 0;
                if (!first.isEmpty()) a[got++] = Float.parseFloat(first);
                i++;
                while (got < need && i < t.length) a[got++] = Float.parseFloat(t[i++]);
                switch (cmd) {
                    case 'M': path.moveTo(a[0], a[1]); break;
                    case 'L': path.lineTo(a[0], a[1]); break;
                    case 'C': path.cubicTo(a[0], a[1], a[2], a[3], a[4], a[5]); break;
                    case 'Q': path.quadTo(a[0], a[1], a[2], a[3]); break;
                    case 'Z': path.close(); break;
                    case 'O': path.addCircle(a[0], a[1], a[2], Path.Direction.CW); break;
                    default: break;
                }
            }
        }

        @Override
        protected void onBoundsChange(android.graphics.Rect bounds) {
            RectF b = new RectF(bounds);
            float s = Math.min(b.width(), b.height()) / 24f;
            android.graphics.Matrix m = new android.graphics.Matrix();
            m.setScale(s, s);
            m.postTranslate(b.left + (b.width() - 24 * s) / 2, b.top + (b.height() - 24 * s) / 2);
            path.transform(m, scaled);
        }

        @Override
        public void draw(Canvas c) {
            c.drawPath(scaled, paint);
        }

        @Override
        public void setAlpha(int alpha) {
            paint.setAlpha(alpha);
        }

        @Override
        public void setColorFilter(ColorFilter cf) {
            paint.setColorFilter(cf);
        }

        @Override
        @SuppressWarnings("deprecation")
        public int getOpacity() {
            return PixelFormat.TRANSLUCENT;
        }
    }
}
