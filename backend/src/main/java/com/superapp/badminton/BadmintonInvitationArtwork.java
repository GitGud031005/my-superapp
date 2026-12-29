package com.superapp.badminton;

import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.font.TextLayout;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;

import static java.awt.Color.BLACK;
import static java.awt.Color.WHITE;

final class BadmintonInvitationArtwork {
    private static final int WIDTH = 1240;
    private static final int HEADLINE_HEIGHT = 138;
    private static final int HEADLINE_PADDING = 10;
    private static final int MESSAGE_TOP = 256;
    private static final Color RED = new Color(0xff0000);
    private static final Color DARK_RED = new Color(0xa10014);
    private static final Color ACTION_RED = new Color(0xe3001b);
    private static final Color INK = new Color(0x282626);
    private static final Color PAPER = new Color(0xebe2cc);
    private static final Locale VI = Locale.forLanguageTag("vi-VN");
    private static final Font DISPLAY = new Font(Font.SANS_SERIF, Font.BOLD, 1);
    private static final String[] TILE_FAMILIES = {Font.SANS_SERIF, Font.SERIF, Font.MONOSPACED};
    private static final Pattern GRAPHEME = Pattern.compile("\\X");
    private static final BufferedImage SHUTTLECOCK = loadShuttlecock();

    private static final ConcurrentHashMap<String, byte[]> POSTERS = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<ButtonKey, byte[]> BUTTONS = new ConcurrentHashMap<>();

    private BadmintonInvitationArtwork() {}

    // Cached arrays are shared within this package and must be treated as read-only.
    static byte[] poster(String day) {
        return POSTERS.computeIfAbsent(day, BadmintonInvitationArtwork::drawPoster);
    }

    private static byte[] drawPoster(String day) {
        return png(WIDTH, 470, graphics -> {
            posterBackground(graphics, 470);
            drawShuttlecock(graphics, 747, 49, 442, 383);
            graphics.rotate(Math.toRadians(-6), 366, 241);
            headline(graphics, "KÈO CẦU", 57, 74, false);
            headline(graphics, day.toUpperCase(VI), 76, 233, true);
        });
    }

    private static void posterBackground(Graphics2D graphics, int height) {
        rings(graphics, 927, 224, 56);
        graphics.setColor(new Color(33, 0, 6, 92));
        for (int angle = 10; angle < 370; angle += 21) {
            graphics.fillArc(-233, -936, 2320, 2320, angle, 3);
        }
        graphics.setColor(new Color(72, 0, 9, 190));
        for (int y = 5; y < height; y += 13) {
            for (int x = 5; x < WIDTH; x += 13) {
                graphics.fillOval(x, y, 4, 4);
            }
        }
    }

    static byte[] reminderPoster() {
        return png(WIDTH, 348, g -> {
            posterBackground(g, 348);
            g.setColor(BLACK);
            g.fillPolygon(new int[]{0, 909, 848, 945, 836, 887, 0},
                    new int[]{85, 9, 79, 57, 209, 224, 301}, 7);
            g.rotate(Math.toRadians(-5), 422, 155);
            tiles(g, "CHỐT KÈO", 24, 60, 796, 190, 130, false);
            g.rotate(Math.toRadians(5), 422, 155);
            drawShuttlecock(g, 834, 0, 398, 334);
            g.setColor(BLACK);
            g.fillPolygon(new int[]{0, 341, 258, 741, 677, 1240, 1240, 0},
                    new int[]{318, 293, 321, 274, 302, 271, 348, 348}, 8);
        });
    }

    static byte[] challenge(BadmintonInvitationEmail.Challenge text) {
        var probe = new BufferedImage(1, 1, BufferedImage.TYPE_INT_ARGB);
        var measure = configured(probe);
        Fitted message;
        try {
            message = fit(measure, text.message(), 1082, 421, 64);
        } finally {
            measure.dispose();
        }
        int signatureTop = MESSAGE_TOP + message.height() + 12;
        int cardHeight = signatureTop + 70 + 19;
        return png(WIDTH, cardHeight + 81, graphics -> {
            graphics.setColor(INK);
            graphics.fillRect(46, 74, 1176, cardHeight - 10);
            graphics.translate(22, 42);
            graphics.rotate(Math.toRadians(-3), 588, cardHeight / 2.0);
            graphics.clipRect(0, 0, 1176, cardHeight);
            rings(graphics, 588, cardHeight / 2, 59);
            drawShuttlecock(graphics, 82, 33, 163, 161);

            graphics.setColor(ACTION_RED);
            graphics.fillPolygon(new int[]{77, 258, 248, 67}, new int[]{202, 202, 244, 244}, 4);
            graphics.setColor(BLACK);
            graphics.fillPolygon(new int[]{73, 254, 244, 63}, new int[]{197, 197, 239, 239}, 4);
            graphics.setFont(DISPLAY.deriveFont(29f));
            graphics.setColor(WHITE);
            centered(graphics, "Chiến Thư", 160, 226);

            var opening = fit(graphics, text.opening(), 844, 199, 69);
            draw(graphics, opening, 278, MESSAGE_TOP - 28 - opening.height(), 844, opening.height(), false);
            draw(graphics, message, 47, MESSAGE_TOP, 1082, message.height(), false);
            tiles(graphics, "— " + text.signature(), 45, signatureTop, 1085, 70, 42, true);
        });
    }

    static byte[] button(String label, boolean primary) {
        return BUTTONS.computeIfAbsent(new ButtonKey(label, primary),
                (key) -> drawButton(key.label(), key.primary()));
    }

    private static byte[] drawButton(String label, boolean primary) {
        return png(600, 89, graphics -> {
            int[] x = primary ? new int[]{31, 597, 568, 3} : new int[]{3, 569, 597, 32};
            graphics.setColor(BLACK);
            graphics.fillPolygon(x, new int[]{6, 6, 88, 88}, 4);
            graphics.setColor(primary ? ACTION_RED : INK);
            graphics.fillPolygon(x, new int[]{0, 0, 82, 82}, 4);
            graphics.setColor(WHITE);
            graphics.setFont(DISPLAY.deriveFont(36f));
            centered(graphics, label, 300, 54);
        });
    }

    private static void rings(Graphics2D graphics, int centerX, int centerY, int step) {
        for (int ring = 23; ring > 0; ring--) {
            int radius = ring * step;
            graphics.setColor(ring % 2 == 1 ? RED : DARK_RED);
            graphics.fillOval(centerX - radius, centerY - radius, radius * 2, radius * 2);
        }
    }

    static void headline(Graphics2D graphics, String text, int x, int y, boolean invert) {
        var font = DISPLAY.deriveFont(108f);
        var context = graphics.getFontRenderContext();
        var line = new TextLayout(text, font, context);
        double scale = Math.min(565 / line.getAdvance(),
                (HEADLINE_HEIGHT - 2 * HEADLINE_PADDING) / line.getBounds().getHeight());
        if (scale < 1) {
            font = font.deriveFont((float) (font.getSize2D() * scale));
            line = new TextLayout(text, font, context);
        }
        // Center the ink, including Vietnamese tone marks, on one baseline across both tiles.
        float baseline = (float) (y + HEADLINE_HEIGHT / 2.0 - line.getBounds().getCenterY());
        boolean dark = !invert;
        for (String piece : text.split(" ", 2)) {
            var word = new TextLayout(piece, font, context);
            int tileWidth = Math.round(word.getAdvance()) + 31;
            graphics.setColor(new Color(90, 0, 10, 200));
            graphics.fillRect(x + 9, y + 10, tileWidth, HEADLINE_HEIGHT);
            graphics.setColor(dark ? BLACK : PAPER);
            graphics.fillRect(x, y, tileWidth, HEADLINE_HEIGHT);
            graphics.setColor(dark ? WHITE : BLACK);
            word.draw(graphics, x + (tileWidth - word.getAdvance()) / 2, baseline);
            x += tileWidth;
            dark = !dark;
        }
    }

    private static void centered(Graphics2D graphics, String text, int center, int baseline) {
        graphics.drawString(text, center - graphics.getFontMetrics().stringWidth(text) / 2f, baseline);
    }

    private static void drawShuttlecock(Graphics2D graphics, int x, int y, int width, int height) {
        double scale = Math.min((double) width / SHUTTLECOCK.getWidth(), (double) height / SHUTTLECOCK.getHeight());
        int imageWidth = (int) Math.round(SHUTTLECOCK.getWidth() * scale);
        int imageHeight = (int) Math.round(SHUTTLECOCK.getHeight() * scale);
        graphics.drawImage(SHUTTLECOCK, x + (width - imageWidth) / 2, y + (height - imageHeight) / 2,
                imageWidth, imageHeight, null);
    }

    private static void tiles(Graphics2D graphics, String copy, int x, int y, int width, int height,
                              int maxSize, boolean alignEnd) {
        draw(graphics, fit(graphics, copy, width, height, maxSize), x, y, width, height, alignEnd);
    }

    private static Fitted fit(Graphics2D graphics, String copy, int width, int height, int maxSize) {
        String text = Normalizer.normalize(copy, Normalizer.Form.NFC);
        int size = maxSize;
        var lines = wrap(graphics, text, size, width);
        while (lines.size() * lineHeight(size) > height && size > 8) {
            size -= 2;
            lines = wrap(graphics, text, size, width);
        }
        return new Fitted(lines, lineHeight(size));
    }

    private static void draw(Graphics2D graphics, Fitted fitted, int x, int y, int width, int height, boolean alignEnd) {
        int lineHeight = fitted.lineHeight();
        float top = y + (height - fitted.height()) / 2f;
        for (var line : fitted.lines()) {
            int lineWidth = line.stream().mapToInt(Tile::width).sum();
            float left = alignEnd ? x + width - lineWidth : x + (width - lineWidth) / 2f;
            for (var tile : line) {
                if (tile.layout() != null) {
                    paintTile(graphics, tile, left, top, lineHeight);
                }
                left += tile.width();
            }
            top += lineHeight;
        }
    }

    private static int lineHeight(int size) {
        return Math.round(size * 1.4f) + 7;
    }

    private static List<List<Tile>> wrap(Graphics2D graphics, String text, int size, int maxWidth) {
        var random = new Random(text.hashCode());
        var lines = new ArrayList<List<Tile>>();
        var line = new ArrayList<Tile>();
        int lineWidth = 0;
        int space = Math.max(7, size / 3);
        var gap = new Tile(null, null, null, space, 0);
        for (String word : text.split("\\s+")) {
            var letters = GRAPHEME.matcher(word).results().map(MatchResult::group)
                    .map(letter -> tile(graphics, letter, size, random)).toList();
            int wordWidth = letters.stream().mapToInt(Tile::width).sum();
            if (!line.isEmpty()) {
                if (lineWidth + space + wordWidth > maxWidth) {
                    lines.add(line);
                    line = new ArrayList<>();
                    lineWidth = 0;
                } else {
                    line.add(gap);
                    lineWidth += space;
                }
            }
            for (var letter : letters) {
                if (!line.isEmpty() && lineWidth + letter.width() > maxWidth) {
                    lines.add(line);
                    line = new ArrayList<>();
                    lineWidth = 0;
                }
                line.add(letter);
                lineWidth += letter.width();
            }
        }
        if (!line.isEmpty()) {
            lines.add(line);
        }
        return lines;
    }

    private static Tile tile(Graphics2D graphics, String letter, int size, Random random) {
        String variant = random.nextInt(3) == 0 ? letter.toUpperCase(VI) : letter;
        var font = new Font(TILE_FAMILIES[random.nextInt(TILE_FAMILIES.length)], Font.BOLD, size)
                .deriveFont(size * (0.9f + random.nextFloat() * 0.16f));
        var layout = new TextLayout(variant, font, graphics.getFontRenderContext());
        int palette = random.nextInt(10);
        Color paper = palette < 2 ? BLACK : palette < 4 ? PAPER : WHITE;
        Color ink = palette < 2 ? WHITE : palette == 4 ? DARK_RED : BLACK;
        return new Tile(layout, ink, paper, (int) Math.ceil(layout.getAdvance()) + 10, random.nextInt(11) - 5);
    }

    private static void paintTile(Graphics2D graphics, Tile tile, float x, float y, int height) {
        AffineTransform original = graphics.getTransform();
        graphics.translate(x, y);
        graphics.rotate(Math.toRadians(tile.angle()), tile.width() / 2f, height / 2f);
        TextLayout layout = tile.layout();
        var bounds = layout.getBounds();
        int paperHeight = (int) Math.ceil(bounds.getHeight()) + 9;
        int paperTop = (height - paperHeight) / 2;
        graphics.setColor(new Color(0, 0, 0, 125));
        graphics.fillRect(2, paperTop + 3, tile.width() - 1, paperHeight);
        graphics.setColor(tile.paper());
        graphics.fillRect(0, paperTop, tile.width() - 1, paperHeight);
        graphics.setColor(tile.ink());
        layout.draw(graphics, (float) ((tile.width() - 1 - bounds.getWidth()) / 2 - bounds.getX()),
                (float) (paperTop + (paperHeight - bounds.getHeight()) / 2 - bounds.getY()));
        graphics.setTransform(original);
    }

    private static BufferedImage loadShuttlecock() {
        try (var stream = BadmintonInvitationArtwork.class.getResourceAsStream("/badminton/shuttlecock.png")) {
            if (stream == null) {
                throw new IllegalStateException("The badminton shuttlecock artwork is missing");
            }
            return ImageIO.read(stream);
        } catch (IOException exception) {
            throw new UncheckedIOException("Could not read the shuttlecock artwork", exception);
        }
    }

    private static Graphics2D configured(BufferedImage image) {
        Graphics2D graphics = image.createGraphics();
        graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        return graphics;
    }

    private static byte[] png(int width, int height, Consumer<Graphics2D> draw) {
        var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = configured(image);
        try {
            draw.accept(graphics);
        } finally {
            graphics.dispose();
        }
        try {
            var output = new ByteArrayOutputStream();
            ImageIO.write(image, "png", output);
            return output.toByteArray();
        } catch (IOException exception) {
            throw new UncheckedIOException("Could not render badminton artwork", exception);
        }
    }

    private record ButtonKey(String label, boolean primary) {}

    private record Tile(TextLayout layout, Color ink, Color paper, int width, int angle) {}

    private record Fitted(List<List<Tile>> lines, int lineHeight) {
        int height() {
            return lines.size() * lineHeight;
        }
    }
}
