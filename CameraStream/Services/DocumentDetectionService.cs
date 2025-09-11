namespace CameraStream.Services
{
    using CameraStream.Models;
    using Emgu.CV;
    using Emgu.CV.CvEnum;
    using Emgu.CV.Structure;
    using Emgu.CV.Util;
    using System;
    using System.Collections.Generic;
    using System.Drawing;
    using System.IO;
    using System.Linq;
    using System.Runtime.Versioning;
    using System.Threading.Tasks;

    [SupportedOSPlatform("windows")]
    public class DocumentDetectionService : IDocumentDetectionService
    {
        private const int MIN_CONTOUR_AREA = 10000;
        private const double EPSILON_FACTOR = 0.02;
        private const int GAUSSIAN_KERNEL_SIZE = 5;
        private const double CANNY_THRESHOLD1 = 50;
        private const double CANNY_THRESHOLD2 = 150;

        public async Task<DocumentDetectionResult> DetectDocumentAsync(string base64Image)
        {
            try
            {
                var imageData = base64Image.Replace("data:image/jpeg;base64,", "");
                var imageBytes = Convert.FromBase64String(imageData);
                return await DetectDocumentFromBytesAsync(imageBytes);
            }
            catch (Exception)
            {
                return new DocumentDetectionResult
                {
                    DocumentFound = false,
                    ConfidenceScore = 0,
                    OriginalImageBase64 = base64Image
                };
            }
        }

        public async Task<DocumentDetectionResult> DetectDocumentFromBytesAsync(byte[] imageBytes)
        {
            return await Task.Run(() =>
            {
                try
                {
                    using var mat = new Mat();
                    CvInvoke.Imdecode(imageBytes, ImreadModes.AnyColor, mat);

                    if (mat.IsEmpty)
                        return new DocumentDetectionResult { DocumentFound = false };

                    var result = ProcessImageForDocumentDetection(mat);
                    result.OriginalImageBase64 = Convert.ToBase64String(imageBytes);

                    return result;
                }
                catch (Exception)
                {
                    return new DocumentDetectionResult { DocumentFound = false };
                }
            });
        }

        public async Task<string> ApplyPerspectiveCorrectionAsync(string base64Image, DocumentDetectionResult detectionResult)
        {
            if (!detectionResult.DocumentFound || detectionResult.DocumentCorners.Count != 4)
                return base64Image;

            return await Task.Run(() =>
            {
                try
                {
                    var imageData = base64Image.Replace("data:image/jpeg;base64,", "");
                    var imageBytes = Convert.FromBase64String(imageData);

                    using var mat = new Mat();
                    CvInvoke.Imdecode(imageBytes, ImreadModes.AnyColor, mat);

                    if (mat.IsEmpty)
                        return base64Image;

                    var correctedMat = ApplyPerspectiveCorrection(mat, detectionResult.DocumentCorners);
                    
                    using var ms = new MemoryStream();
                    var bytes = correctedMat.ToImage<Bgr, byte>().ToJpegData();
                    ms.Write(bytes, 0, bytes.Length);
                    var correctedBase64 = Convert.ToBase64String(ms.ToArray());
                    
                    correctedMat.Dispose();
                    return correctedBase64;
                }
                catch (Exception)
                {
                    return base64Image;
                }
            });
        }

        private DocumentDetectionResult ProcessImageForDocumentDetection(Mat originalMat)
        {
            var result = new DocumentDetectionResult();

            using var grayMat = new Mat();
            using var blurredMat = new Mat();
            using var cannyMat = new Mat();

            // Convert to grayscale
            CvInvoke.CvtColor(originalMat, grayMat, ColorConversion.Bgr2Gray);

            // Apply Gaussian blur
            CvInvoke.GaussianBlur(grayMat, blurredMat, new Size(GAUSSIAN_KERNEL_SIZE, GAUSSIAN_KERNEL_SIZE), 0);

            // Apply Canny edge detection
            CvInvoke.Canny(blurredMat, cannyMat, CANNY_THRESHOLD1, CANNY_THRESHOLD2);

            // Find contours
            using var contours = new VectorOfVectorOfPoint();
            using var hierarchy = new Mat();
            CvInvoke.FindContours(cannyMat, contours, hierarchy, RetrType.External, ChainApproxMethod.ChainApproxSimple);

            var documentContour = FindLargestRectangularContour(contours);

            if (documentContour != null && documentContour.Size > 0)
            {
                var corners = GetDocumentCorners(documentContour);
                if (corners.Count == 4)
                {
                    result.DocumentFound = true;
                    result.DocumentCorners = corners;
                    result.DocumentArea = CvInvoke.ContourArea(documentContour);
                    result.ConfidenceScore = CalculateConfidenceScore(documentContour, originalMat.Size);
                    result.BoundingRectangle = CvInvoke.BoundingRectangle(documentContour);

                    // Create visualization
                    var visualizationMat = CreateVisualization(originalMat, corners);
                    using var ms = new MemoryStream();
                    var bytes = visualizationMat.ToImage<Bgr, byte>().ToJpegData();
                    ms.Write(bytes, 0, bytes.Length);
                    result.ProcessedImageBase64 = Convert.ToBase64String(ms.ToArray());
                    visualizationMat.Dispose();

                    // Check if document is stable (more lenient check)
                    result.IsDocumentStable = result.ConfidenceScore > 0.3;
                }
            }

            return result;
        }

        private VectorOfPoint FindLargestRectangularContour(VectorOfVectorOfPoint contours)
        {
            VectorOfPoint bestContour = null;
            double maxArea = 0;

            for (int i = 0; i < contours.Size; i++)
            {
                using var contour = contours[i];
                var area = CvInvoke.ContourArea(contour);

                if (area < MIN_CONTOUR_AREA)
                    continue;

                // Approximate contour
                using var approxContour = new VectorOfPoint();
                var epsilon = EPSILON_FACTOR * CvInvoke.ArcLength(contour, true);
                CvInvoke.ApproxPolyDP(contour, approxContour, epsilon, true);

                // Check if it's roughly rectangular (4 corners)
                if (approxContour.Size == 4 && area > maxArea)
                {
                    maxArea = area;
                    bestContour?.Dispose();
                    bestContour = new VectorOfPoint(approxContour.ToArray());
                }
            }

            return bestContour;
        }

        private List<PointF> GetDocumentCorners(VectorOfPoint contour)
        {
            var points = contour.ToArray();
            if (points.Length != 4)
                return new List<PointF>();

            // Order points: top-left, top-right, bottom-right, bottom-left
            var orderedPoints = points
                .OrderBy(p => p.X + p.Y)
                .ToList();

            var topLeft = orderedPoints[0];
            var bottomRight = orderedPoints[3];

            var remaining = orderedPoints.Skip(1).Take(2).ToList();
            var topRight = remaining.OrderBy(p => p.Y - p.X).First();
            var bottomLeft = remaining.OrderBy(p => p.X - p.Y).First();

            return new List<PointF>
            {
                new PointF(topLeft.X, topLeft.Y),
                new PointF(topRight.X, topRight.Y),
                new PointF(bottomRight.X, bottomRight.Y),
                new PointF(bottomLeft.X, bottomLeft.Y)
            };
        }

        private double CalculateConfidenceScore(VectorOfPoint contour, Size imageSize)
        {
            var area = CvInvoke.ContourArea(contour);
            var imageArea = imageSize.Width * imageSize.Height;
            var areaRatio = area / imageArea;

            // More realistic confidence calculation
            // Documents should be between 10% and 80% of image area for good detection
            double areaScore;
            if (areaRatio < 0.1)
                areaScore = areaRatio * 5; // Scale up small documents
            else if (areaRatio > 0.8)
                areaScore = Math.Max(0.2, 1.0 - (areaRatio - 0.8) * 2); // Scale down very large documents
            else
                areaScore = 0.5 + (areaRatio - 0.1) * 0.7; // Sweet spot: 0.5 to 1.0
            
            // Ensure we have a reasonable baseline confidence for detected rectangles
            var baseScore = Math.Max(0.4, Math.Min(areaScore, 1.0));
            
            return baseScore;
        }

        private Mat CreateVisualization(Mat originalMat, List<PointF> corners)
        {
            var visualizationMat = originalMat.Clone();

            if (corners.Count == 4)
            {
                var points = corners.Select(c => new Point((int)c.X, (int)c.Y)).ToArray();
                
                // Draw document outline
                for (int i = 0; i < 4; i++)
                {
                    var startPoint = points[i];
                    var endPoint = points[(i + 1) % 4];
                    CvInvoke.Line(visualizationMat, startPoint, endPoint, new MCvScalar(0, 255, 0), 3);
                }

                // Draw corner circles
                foreach (var point in points)
                {
                    CvInvoke.Circle(visualizationMat, point, 10, new MCvScalar(0, 0, 255), -1);
                }
            }

            return visualizationMat;
        }

        private Mat ApplyPerspectiveCorrection(Mat originalMat, List<PointF> corners)
        {
            if (corners.Count != 4)
                return originalMat.Clone();

            // Calculate output size based on document dimensions
            var width = Math.Max(
                Distance(corners[0], corners[1]),
                Distance(corners[2], corners[3])
            );
            var height = Math.Max(
                Distance(corners[1], corners[2]),
                Distance(corners[3], corners[0])
            );

            var outputSize = new Size((int)width, (int)height);

            // Define source and destination points
            var sourcePoints = corners.Select(c => new PointF(c.X, c.Y)).ToArray();
            var destPoints = new PointF[]
            {
                new PointF(0, 0),
                new PointF(outputSize.Width - 1, 0),
                new PointF(outputSize.Width - 1, outputSize.Height - 1),
                new PointF(0, outputSize.Height - 1)
            };

            // Calculate perspective transform matrix using VectorOfPointF
            using var sourceVector = new VectorOfPointF(sourcePoints);
            using var destVector = new VectorOfPointF(destPoints);
            using var transformMatrix = CvInvoke.GetPerspectiveTransform(sourceVector, destVector);
            
            // Apply perspective transformation
            var correctedMat = new Mat();
            CvInvoke.WarpPerspective(originalMat, correctedMat, transformMatrix, outputSize);

            return correctedMat;
        }

        private double Distance(PointF p1, PointF p2)
        {
            var dx = p1.X - p2.X;
            var dy = p1.Y - p2.Y;
            return Math.Sqrt(dx * dx + dy * dy);
        }
    }
}