import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import javax.imageio.ImageIO;

// Single-source JDK tool: no extra image packages or platform-specific binaries.
class MobileIcons {
    private static final Color BLUE = new Color(0x0e608e);
    private final BufferedImage icon;

    MobileIcons() throws IOException {
        icon = ImageIO.read(Path.of("../build/appicon.png").toFile());
    }

    private void render(Path path, BufferedImage canvas, int size, Color background) throws IOException {
        int width = canvas.getWidth();
        int height = canvas.getHeight();
        int iconHeight = Math.round(size * (float) icon.getHeight() / icon.getWidth());
        var g = canvas.createGraphics();
        if (background != null) {
            g.setColor(background);
            g.fillRect(0, 0, width, height);
        }
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(icon, (width - size) / 2, (height - iconHeight) / 2, size, iconHeight, null);
        g.dispose();
        ImageIO.write(canvas, "png", path.toFile());
    }

    private void android() throws IOException {
        Path res = Path.of("android/app/src/main/res");
        var densities = Map.of("mdpi", 48, "hdpi", 72, "xhdpi", 96, "xxhdpi", 144, "xxxhdpi", 192);
        for (var density : densities.entrySet()) {
            Path dir = res.resolve("mipmap-" + density.getKey());
            int size = density.getValue();
            Path launcher = dir.resolve("ic_launcher.png");
            render(launcher, new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB), size, null);
            Files.copy(launcher, dir.resolve("ic_launcher_round.png"), StandardCopyOption.REPLACE_EXISTING);
            // Adaptive icons have a 108dp canvas, but only the center survives all launcher masks.
            int adaptive = size * 108 / 48;
            render(dir.resolve("ic_launcher_foreground.png"),
                new BufferedImage(adaptive, adaptive, BufferedImage.TYPE_INT_ARGB), adaptive / 2, null);
        }
        // Preserve the template's orientation- and density-specific splash dimensions.
        try (var directories = Files.newDirectoryStream(res, "drawable*")) {
            for (Path dir : directories) {
                Path path = dir.resolve("splash.png");
                if (!Files.isRegularFile(path)) continue;
                var canvas = ImageIO.read(path.toFile());
                render(path, canvas, Math.min(canvas.getWidth(), canvas.getHeight()) / 4, Color.WHITE);
            }
        }
    }

    private void ios() throws IOException {
        Path assets = Path.of("ios/App/App/Assets.xcassets");
        // The iOS marketing icon must be opaque, with no alpha channel.
        render(assets.resolve("AppIcon.appiconset/AppIcon-512@2x.png"),
            new BufferedImage(1024, 1024, BufferedImage.TYPE_INT_RGB), 920, BLUE);
        Path splash = assets.resolve("Splash.imageset/splash-2732x2732.png");
        render(splash, new BufferedImage(2732, 2732, BufferedImage.TYPE_INT_RGB), 360, Color.WHITE);
        for (int i = 1; i <= 2; i++) {
            Files.copy(splash, splash.resolveSibling("splash-2732x2732-" + i + ".png"), StandardCopyOption.REPLACE_EXISTING);
        }
    }

    public static void main(String[] args) throws IOException {
        var icons = new MobileIcons();
        switch (args[0]) {
            case "android" -> icons.android();
            case "ios" -> icons.ios();
            default -> throw new IllegalArgumentException(args[0]);
        }
    }
}
