namespace CameraStream.Hubs
{
    using CameraStream.Models;
    using System.Collections.Generic;
    using System.Threading.Channels;
    using System.Threading.Tasks;

    public interface IDocumentHub
    {
        // Existing methods from IConnectionHub
        Task UpdateOnlineUsers(List<User> userList);
        Task CallAccepted(User acceptingUser);
        Task CallDeclined(User decliningUser, string reason);
        Task IncomingCall(User callingUser);
        Task ReceiveData(User signalingUser, string signal);
        Task UploadStream(ChannelReader<string> stream);
        Task CallEnded(User signalingUser, string signal);

        // New document detection methods
        Task ReceiveDocumentDetection(User user, DocumentDetectionResult detectionResult);
        Task DocumentCaptured(User user, object captureResult);
        Task DocumentCaptureError(string errorMessage);
        Task DocumentProcessingError(string errorMessage);
    }
}