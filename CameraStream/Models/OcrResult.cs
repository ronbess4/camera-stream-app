namespace CameraStream.Models
{
    using System;
    using System.Collections.Generic;

    public class OcrResult
    {
        public bool Success { get; set; }
        public string Text { get; set; } = string.Empty;
        public double Confidence { get; set; }
        public string Language { get; set; } = "en";
        public List<OcrBlock> Blocks { get; set; } = new List<OcrBlock>();
        public TimeSpan ProcessingTime { get; set; }
        public string ErrorMessage { get; set; } = string.Empty;
    }

    public class OcrBlock
    {
        public string Text { get; set; } = string.Empty;
        public double Confidence { get; set; }
        public BoundingBox BoundingBox { get; set; } = new BoundingBox();
    }

    public class BoundingBox
    {
        public int X { get; set; }
        public int Y { get; set; }
        public int Width { get; set; }
        public int Height { get; set; }
    }
}