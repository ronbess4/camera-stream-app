namespace CameraStream.Services
{
    using CameraStream.Models;
    using System.Threading.Tasks;

    public interface IOcrService
    {
        Task<Models.OcrResult> ExtractTextAsync(string base64Image, string language = "en");
        Task<Models.OcrResult> ExtractTextFromBytesAsync(byte[] imageBytes, string language = "en");
        Task<Models.OcrResult> ExtractTextWithBoundingBoxesAsync(string base64Image, string language = "en");
        bool IsLicensed { get; }
        string GetLicenseStatus();
    }
}