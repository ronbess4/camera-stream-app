namespace CameraStream.Services
{
    using CameraStream.Models;
    using System.Threading.Tasks;

    public interface IDocumentDetectionService
    {
        Task<DocumentDetectionResult> DetectDocumentAsync(string base64Image);
        Task<DocumentDetectionResult> DetectDocumentFromBytesAsync(byte[] imageBytes);
        Task<string> ApplyPerspectiveCorrectionAsync(string base64Image, DocumentDetectionResult detectionResult);
    }
}