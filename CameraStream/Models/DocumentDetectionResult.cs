namespace CameraStream.Models
{
    using System.Collections.Generic;
    using System.Drawing;

    public class DocumentDetectionResult
    {
        public bool DocumentFound { get; set; }
        public List<PointF> DocumentCorners { get; set; } = new List<PointF>();
        public double DocumentArea { get; set; }
        public double ConfidenceScore { get; set; }
        public string ProcessedImageBase64 { get; set; } = string.Empty;
        public string OriginalImageBase64 { get; set; } = string.Empty;
        public Rectangle BoundingRectangle { get; set; }
        public bool IsDocumentStable { get; set; }
    }
}