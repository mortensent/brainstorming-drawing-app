package app.linkboard.editor;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.function.Consumer;

/** Splits what arrives into lines of UTF-8. A line may come in pieces, or several at once. */
final class Lines {
    static final int LONGEST = 16 * 1024 * 1024;

    private Lines() {}

    /** Returns when the other side closes. */
    static void read(InputStream in, Consumer<String> line) throws IOException {
        byte[] piece = new byte[16 * 1024];
        ByteArrayOutputStream held = new ByteArrayOutputStream();
        for (int n; (n = in.read(piece)) >= 0; ) {
            int from = 0;
            for (int i = 0; i < n; i++) {
                if (piece[i] != '\n') continue;
                held.write(piece, from, i - from);
                line.accept(held.toString("UTF-8"));
                held.reset();
                from = i + 1;
            }
            held.write(piece, from, n - from);
            if (held.size() > LONGEST) throw new IOException("Line too long");
        }
    }
}
