import ij.IJ;
import ij.ImagePlus;
import ij.measure.Measurements;
import ij.measure.ResultsTable;
import ij.plugin.filter.BackgroundSubtracter;
import ij.plugin.filter.ParticleAnalyzer;
import ij.process.AutoThresholder;
import ij.process.ImageProcessor;
import java.nio.file.Path;
import java.util.Locale;

/**
 * Single-frame reference for the synthetic D1.png through D7.png images.
 * Run from the repository root with JDK 17 and net.imagej:ij:1.54p.
 * java -Djava.awt.headless=true -cp ij.jar tests/ImageJBaseline.java examples
 * Append --fill-holes to enable Analyze Particles > Include Holes.
 * Alternatively, --subtract-background runs Subtract Background before Otsu
 * and also enables Include Holes. No input images are overwritten.
 * Coordinates are in pixels, area in square pixels and diameter in micrometres.
 * Each row describes a detection. Row order does not establish track identity.
 */
public final class ImageJBaseline {
    private static final double UM_PER_PIXEL = 2.0;
    private static final double MIN_AREA_PX = 100.0;

    public static void main(String[] args) {
        boolean subtractBackground = args.length == 2 && "--subtract-background".equals(args[1]);
        boolean includeHoles = subtractBackground || (args.length == 2 && "--fill-holes".equals(args[1]));
        if (args.length != 1 && !includeHoles) {
            throw new IllegalArgumentException(
                    "Usage: ImageJBaseline <directory> [--fill-holes | --subtract-background]");
        }
        Path folder = Path.of(args[0]);
        // By default ImageJ flood-fills connected foreground, excluding interior holes.
        // Include Holes traces the outer edge and counts enclosed holes in the area.
        // https://imagej.net/ij/docs/menus/analyze.html
        int options = ParticleAnalyzer.SHOW_NONE;
        if (includeHoles) options |= ParticleAnalyzer.INCLUDE_HOLES;
        System.out.println("day,x,y,area,diameter");
        for (int day = 1; day <= 7; day++) {
            Path path = folder.resolve("D" + day + ".png");
            ImagePlus image = IJ.openImage(path.toString());
            if (image == null || image.getType() != ImagePlus.GRAY8) {
                throw new IllegalArgumentException("Expected an 8-bit grayscale PNG at " + path);
            }
            image.setCalibration(null);
            ImageProcessor ip = image.getProcessor();
            if (subtractBackground) {
                // Subtract the background using an 80 px rolling ball on a light field.
                // Sliding paraboloid off, 3x3 mean presmoothing on, corner correction off.
                new BackgroundSubtracter().rollingBallBackground(ip, 80.0, false, true, false, true, false);
            }
            // Global Otsu on each whole frame. A light background selects dark objects.
            ip.setAutoThreshold(AutoThresholder.Method.Otsu, false, ImageProcessor.NO_LUT_UPDATE);
            // No watershed or exclusion of edge particles.
            // Area is at least 100 px^2. All circularities from 0 through 1 are allowed.
            ResultsTable results = new ResultsTable();
            ParticleAnalyzer analyzer = new ParticleAnalyzer(
                    options, Measurements.AREA | Measurements.CENTROID,
                    results, MIN_AREA_PX, Double.POSITIVE_INFINITY, 0.0, 1.0);
            if (!analyzer.analyze(image)) {
                throw new IllegalStateException("Analyze Particles failed on " + path);
            }
            for (int row = 0; row < results.size(); row++) {
                double area = results.getValue("Area", row);
                double diameter = 2 * UM_PER_PIXEL * Math.sqrt(area / Math.PI);
                System.out.printf(Locale.ROOT, "%d,%.9f,%.9f,%.0f,%.12f%n",
                        day, results.getValue("X", row), results.getValue("Y", row), area, diameter);
            }
            image.close();
        }
    }
}
