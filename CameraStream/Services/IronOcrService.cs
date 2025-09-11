namespace CameraStream.Services
{
    using CameraStream.Models;
    using IronOcr;
    using System;
    using System.Collections.Generic;
    using System.Diagnostics;
    using System.Drawing;
    using System.IO;
    using System.Linq;
    using System.Runtime.Versioning;
    using System.Threading.Tasks;

    [SupportedOSPlatform("windows")]
    public class IronOcrService : IOcrService
    {
        private readonly IronTesseract _ocrEngine;

        public IronOcrService()
        {
            // Initialize IronOCR with optimal settings
            _ocrEngine = new IronTesseract();
            
            // Configure for better accuracy
            _ocrEngine.Language = OcrLanguage.English;
            _ocrEngine.Configuration.BlackListCharacters = "";
            _ocrEngine.Configuration.WhiteListCharacters = "";
            _ocrEngine.Configuration.PageSegmentationMode = TesseractPageSegmentationMode.Auto;
            _ocrEngine.Configuration.ReadBarCodes = false; // Disable if not needed for performance
        }

        public bool IsLicensed => License.IsValidLicense(License.LicenseKey);

        public string GetLicenseStatus()
        {
            try
            {
                if (IsLicensed)
                {
                    return "Licensed: Full commercial features available";
                }
                else
                {
                    return "Development Mode: Free for development and testing";
                }
            }
            catch (Exception ex)
            {
                return $"License Status Unknown: {ex.Message}";
            }
        }

        public async Task<Models.OcrResult> ExtractTextAsync(string base64Image, string language = "en")
        {
            try
            {
                var imageData = base64Image.Replace("data:image/jpeg;base64,", "").Replace("data:image/png;base64,", "");
                var imageBytes = Convert.FromBase64String(imageData);
                return await ExtractTextFromBytesAsync(imageBytes, language);
            }
            catch (Exception ex)
            {
                return new Models.OcrResult
                {
                    Success = false,
                    ErrorMessage = $"Failed to process base64 image: {ex.Message}"
                };
            }
        }

        public async Task<Models.OcrResult> ExtractTextFromBytesAsync(byte[] imageBytes, string language = "en")
        {
            return await Task.Run(() =>
            {
                var stopwatch = Stopwatch.StartNew();
                
                try
                {
                    // Set language
                    SetLanguage(language);

                    // Create IronOCR input from bytes
                    using var input = new OcrInput();
                    using var ms = new MemoryStream(imageBytes);
                    input.LoadImage(ms);

                    // Enhance image for better OCR (optional preprocessing)
                    // input.Deskew(); // Straighten tilted images
                    // input.DeNoise(); // Remove image noise
                    
                    // Perform OCR
                    var ironOcrResult = _ocrEngine.Read(input);
                    
                    stopwatch.Stop();

                    return new Models.OcrResult
                    {
                        Success = true,
                        Text = ironOcrResult.Text ?? string.Empty,
                        Confidence = ironOcrResult.Confidence,
                        Language = language,
                        ProcessingTime = stopwatch.Elapsed
                    };
                }
                catch (Exception ex)
                {
                    stopwatch.Stop();
                    
                    return new Models.OcrResult
                    {
                        Success = false,
                        ErrorMessage = $"OCR processing failed: {ex.Message}",
                        ProcessingTime = stopwatch.Elapsed
                    };
                }
            });
        }

        public async Task<Models.OcrResult> ExtractTextWithBoundingBoxesAsync(string base64Image, string language = "en")
        {
            return await Task.Run(() =>
            {
                var stopwatch = Stopwatch.StartNew();
                
                try
                {
                    var imageData = base64Image.Replace("data:image/jpeg;base64,", "").Replace("data:image/png;base64,", "");
                    var imageBytes = Convert.FromBase64String(imageData);

                    // Set language
                    SetLanguage(language);

                    // Create IronOCR input
                    using var input = new OcrInput();
                    using var ms = new MemoryStream(imageBytes);
                    input.LoadImage(ms);

                    // Perform OCR with detailed results
                    var ironOcrResult = _ocrEngine.Read(input);
                    
                    var blocks = ironOcrResult.Blocks?.Select(block => new OcrBlock
                    {
                        Text = block.Text ?? string.Empty,
                        Confidence = block.Confidence,
                        BoundingBox = new BoundingBox
                        {
                            X = block.X,
                            Y = block.Y,
                            Width = block.Width,
                            Height = block.Height
                        }
                    }).ToList() ?? new List<OcrBlock>();

                    stopwatch.Stop();

                    return new Models.OcrResult
                    {
                        Success = true,
                        Text = ironOcrResult.Text ?? string.Empty,
                        Confidence = ironOcrResult.Confidence,
                        Language = language,
                        Blocks = blocks,
                        ProcessingTime = stopwatch.Elapsed
                    };
                }
                catch (Exception ex)
                {
                    stopwatch.Stop();
                    
                    return new Models.OcrResult
                    {
                        Success = false,
                        ErrorMessage = $"OCR processing with bounding boxes failed: {ex.Message}",
                        ProcessingTime = stopwatch.Elapsed
                    };
                }
            });
        }

        private void SetLanguage(string language)
        {
            try
            {
                _ocrEngine.Language = language.ToLower() switch
                {
                    "en" or "eng" or "english" => OcrLanguage.English,
                    "es" or "spa" or "spanish" => OcrLanguage.Spanish,
                    "fr" or "fra" or "french" => OcrLanguage.French,
                    "de" or "deu" or "german" => OcrLanguage.German,
                    "it" or "ita" or "italian" => OcrLanguage.Italian,
                    "pt" or "por" or "portuguese" => OcrLanguage.Portuguese,
                    "ru" or "rus" or "russian" => OcrLanguage.Russian,
                    "zh" or "chi" or "chinese" => OcrLanguage.ChineseSimplified,
                    "ja" or "jpn" or "japanese" => OcrLanguage.Japanese,
                    "ko" or "kor" or "korean" => OcrLanguage.Korean,
                    "ar" or "ara" or "arabic" => OcrLanguage.Arabic,
                    _ => OcrLanguage.English
                };
            }
            catch (Exception)
            {
                // Fallback to English if language setting fails
                _ocrEngine.Language = OcrLanguage.English;
            }
        }

        public void Dispose()
        {
            // IronTesseract doesn't implement IDisposable in the current version
            // The engine resources are managed automatically
        }
    }
}