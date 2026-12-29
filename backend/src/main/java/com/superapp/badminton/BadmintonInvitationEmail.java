package com.superapp.badminton;

import java.net.URI;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.SplittableRandom;

/** Renders the Phantom Troupe invitation for a caller to send as a multipart email. */
public final class BadmintonInvitationEmail {
    private static final Locale VI = Locale.forLanguageTag("vi-VN");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final String POST_SCRIPT_FIRST = "Sự im lặng không thể giúp các hạ trốn tránh";
    private static final String POST_SCRIPT_LAST =
            "Chiến thư này sẽ quay trở lại vào ngày mai cho đến khi có câu trả lời.";
    private static final String ACCEPT = "tiếp chiêu!!!";
    private static final String DECLINE = "cáo lui...";
    // Fill the inbox snippet before clients can pull in the schedule. Ordinary spaces collapse.
    private static final String BLANK_PREHEADER = "&#847;&zwnj;&nbsp;".repeat(96);
    private static final String HIDDEN_PREHEADER = """
            <div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;font-size:0;line-height:0;opacity:0;mso-hide:all">%s</div>"""
            .formatted(BLANK_PREHEADER);

    private BadmintonInvitationEmail() {}

    public record Details(
            LocalDate date,
            LocalTime startTime,
            LocalTime endTime,
            String venueName,
            URI mapsUrl,
            URI acceptUrl,
            URI declineUrl) {
        public Details {
            venueName = requiredText(venueName, 200);
            Objects.requireNonNull(date);
            Objects.requireNonNull(startTime);
            Objects.requireNonNull(endTime);
            requireLink(mapsUrl);
            requireLink(acceptUrl);
            requireLink(declineUrl);
        }
    }

    public record Challenge(String opening, String message, String signature) {
        public Challenge {
            opening = requiredText(opening, 100);
            message = requiredText(message, 350);
            signature = requiredText(signature, 100);
        }
    }

    public record InlineImage(String contentId, byte[] png) {
        public InlineImage {
            png = png.clone();
        }

        @Override
        public byte[] png() {
            return png.clone();
        }
    }

    public record Rendered(String subject, String plainText, String html, List<InlineImage> inlineImages) {}

    /** Reuse an invitation's seed to keep the same letter in retries and reminders. */
    public static Challenge challengeFor(long seed) {
        var random = new SplittableRandom(seed);
        return new Challenge(
                ChallengeCopy.OPENINGS.get(random.nextInt(ChallengeCopy.OPENINGS.size())),
                ChallengeCopy.BODIES.get(random.nextInt(ChallengeCopy.BODIES.size())),
                ChallengeCopy.SIGNATURES.get(random.nextInt(ChallengeCopy.SIGNATURES.size())));
    }

    /**
     * Supply plainText and html as MIME alternatives, then attach the PNGs to the
     * HTML part as inline image/png resources with their matching content IDs.
     */
    public static Rendered render(Details details, Challenge challenge) {
        String day = details.date().getDayOfWeek().getDisplayName(TextStyle.FULL, VI);
        String date = day + " · " + details.date().format(DATE);
        String time = details.startTime().format(TIME) + "–" + details.endTime().format(TIME);
        String subject = "Thư thách đấu";
        String letter = challenge.opening() + "\n" + challenge.message() + "\n— " + challenge.signature();
        // Apps Script also uses each content ID as the attachment filename in Gmail.
        List<InlineImage> images = List.of(
                new InlineImage("an-tich", BadmintonInvitationArtwork.poster(day)),
                new InlineImage("mat-thu", BadmintonInvitationArtwork.challenge(challenge)),
                new InlineImage("badminton-accept", BadmintonInvitationArtwork.button(ACCEPT, true)),
                new InlineImage("badminton-decline", BadmintonInvitationArtwork.button(DECLINE, false)));
        String plainText = """
                PHANTOM TROUPE
                %s

                Ngày đánh: %s
                Giờ lên sân: %s
                Địa điểm: %s
                Mở Google Maps: %s

                Chiến Thư
                %s

                %s %s
                %s %s

                TÁI BÚT
                %s
                %s
                """.formatted(subject, date, time, details.venueName(), details.mapsUrl(), letter,
                ACCEPT, details.acceptUrl(), DECLINE, details.declineUrl(), POST_SCRIPT_FIRST, POST_SCRIPT_LAST);

        String html = """
                <!doctype html>
                <html lang="vi">
                <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
                <body style="margin:0;padding:0;background-color:#eeeceb;color:#0b0b0b;font-family:Arial,sans-serif">
                  %s
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background-color:#eeeceb">
                    <tr><td align="center" style="padding:20px 10px">
                      <table role="presentation" width="100%%" cellspacing="0" cellpadding="0"
                        style="max-width:680px;background-color:#ffffff;border:1px solid #dedad8">
                        <tr><td style="padding:20px">
                          <table role="presentation" width="100%%" cellspacing="0" cellpadding="0"
                            style="border:3px solid #000000;background-color:#000000;color:#ffffff">
                            <tr><td colspan="2" style="padding:10px 14px;font-size:11px;letter-spacing:2px;font-weight:bold">
                              <span aria-hidden="true" style="color:#ff0000">■</span>&nbsp; PHANTOM TROUPE
                            </td></tr>
                            <tr><td colspan="2">%s</td></tr>
                            <tr>
                              <td width="50%%" style="padding:12px;background-color:#ebe2cc;color:#000000;border-right:3px solid #000000">
                                <div style="font-size:11px;font-weight:bold;letter-spacing:1px">NGÀY ĐÁNH</div>
                                <strong style="font-size:19px">%s</strong>
                              </td>
                              <td width="50%%" style="padding:12px;background-color:#ffffff;color:#000000">
                                <div style="font-size:11px;font-weight:bold;letter-spacing:1px">GIỜ LÊN SÂN</div>
                                <strong style="font-size:19px">%s</strong>
                              </td>
                            </tr>
                            <tr><td colspan="2" style="padding:12px;border-left:6px solid #00aeff;border-top:3px solid #000000">
                              <div style="font-size:11px;font-weight:bold;letter-spacing:1px">ĐỊA ĐIỂM</div>
                              <strong style="font-size:21px">%s</strong><br>
                              <a href="%s" style="color:#00aeff;font-size:13px;text-decoration:underline">Mở Google Maps</a>
                            </td></tr>
                          </table>
                          <div style="padding:20px 0 8px">%s</div>
                          <table role="presentation" width="100%%" cellspacing="0" cellpadding="0">
                            <tr>
                              <td width="49%%"><a href="%s" style="color:#a10014">%s</a></td>
                              <td width="2%%">&nbsp;</td>
                              <td width="49%%"><a href="%s" style="color:#282626">%s</a></td>
                            </tr>
                          </table>
                          <p align="center" style="margin:14px 0 0;color:#454041;font-size:13px;line-height:1.5;text-align:center">
                            <strong style="color:#0b0b0b">TÁI BÚT</strong><br>
                            %s<br>
                            %s
                          </p>
                        </td></tr>
                      </table>
                    </td></tr>
                  </table>
                </body>
                </html>
                """.formatted(
                HIDDEN_PREHEADER,
                image(images.get(0), "Kèo cầu " + day, 634),
                escape(date), escape(time), escape(details.venueName()), escape(details.mapsUrl().toASCIIString()),
                image(images.get(1), "Chiến Thư. " + letter.replace('\n', ' '), 640),
                escape(details.acceptUrl().toASCIIString()), image(images.get(2), ACCEPT, 310),
                escape(details.declineUrl().toASCIIString()), image(images.get(3), DECLINE, 310),
                POST_SCRIPT_FIRST, POST_SCRIPT_LAST);
        return new Rendered(subject, plainText, html, images);
    }

    /** A day-before notice for guests who already accepted. No reply links or recipient data. */
    public static Rendered reminder(LocalDate playDate, LocalTime start, LocalTime end, String venue, String courtNumber) {
        String date = playDate.getDayOfWeek().getDisplayName(TextStyle.FULL, VI) + " · " + playDate.format(DATE);
        String time = start.format(TIME) + "–" + end.format(TIME);
        String location = requiredText(venue, 200);
        String number = courtNumber.isBlank() ? "" : requiredText(courtNumber, 12);
        String subject = "Thư xác nhận";
        String title = "Chốt kèo";
        String plainText = """
                %s

                %s
                %s
                %s
                """.formatted(title, date, time, location + (number.isEmpty() ? "" : " · Sân " + number));

        String courtCell = number.isEmpty() ? "" : """
                <td width="26%%" align="center" valign="middle" style="border-left:3px solid #e3001b;color:#ffffff;word-break:break-word">
                  <div style="font-size:15.5px;font-weight:bold;letter-spacing:2px;line-height:1.4;text-transform:uppercase">Sân</div>
                  <strong style="font-size:46px;line-height:1.1;color:#ffdf00">%s</strong>
                </td>
                """.formatted(escape(number));

        String html = """
                <!doctype html>
                <html lang="vi">
                <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
                  <style>@media screen and (max-width:349px) { .play-time { font-size:30px !important } }</style>
                </head>
                <body style="margin:0;padding:0">
                  %s
                  <table role="presentation" align="center" width="100%%" cellpadding="0" cellspacing="0" bgcolor="#000000"
                        style="margin:0 auto;max-width:638px;table-layout:fixed;border:4px solid #000000;font-family:Arial,sans-serif">
                        <tr><td style="line-height:0">
                          <h1 style="margin:0;color:#ffffff;font:bold 24px/1.15 Arial,sans-serif">%s</h1>
                        </td></tr>
                        <tr><td style="padding:5px 5%% 24px 7%%">
                          <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="table-layout:fixed;font-family:Arial,sans-serif">
                            <tr><td style="padding-right:8px;color:#ffffff;word-break:break-word">
                              <p style="margin:0;color:#ffdf00;font-size:16.5px;font-weight:bold;letter-spacing:1px;line-height:1.4;text-transform:uppercase">%s</p>
                              <p class="play-time" style="margin:5.5px 0;font-size:33px;font-weight:900;letter-spacing:-1px;line-height:1.15">%s</p>
                              <p style="margin:0;font-size:21px;font-weight:bold;line-height:1.4">%s</p>
                            </td>%s</tr>
                          </table>
                        </td></tr>
                  </table>
                </body>
                </html>
                """.formatted(HIDDEN_PREHEADER, image(ReminderArt.POSTER, title, 630),
                escape(date), escape(time), escape(location), courtCell);
        return new Rendered(subject, plainText, html, List.of(ReminderArt.POSTER));
    }

    private static class ReminderArt {
        static final InlineImage POSTER = new InlineImage("loi-hen", BadmintonInvitationArtwork.reminderPoster());
    }

    private static String image(InlineImage image, String alt, int width) {
        return "<img src=\"cid:%s\" alt=\"%s\" width=\"%d\" style=\"display:block;width:100%%;height:auto;border:0\">"
                .formatted(image.contentId(), escape(alt), width);
    }

    private static String requiredText(String value, int maxLength) {
        String text = Objects.requireNonNull(value).strip();
        if (text.isEmpty() || text.length() > maxLength || text.codePoints().anyMatch(Character::isISOControl)) {
            throw new IllegalArgumentException("Expected one line of 1–" + maxLength + " characters");
        }
        return text;
    }

    private static void requireLink(URI uri) {
        Objects.requireNonNull(uri);
        if (uri.getHost() == null
                || !("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
            throw new IllegalArgumentException("Invitation links must be absolute HTTP(S) URLs");
        }
    }

    private static String escape(String text) {
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
    }
}
