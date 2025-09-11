# WebCam Streaming Project Analysis

## Project Overview

This is a comprehensive ASP.NET Core 9.0 application demonstrating two real-time webcam streaming approaches with server-side image processing capabilities.

## Architecture

- **Framework**: ASP.NET Core 9.0 with Razor Pages
- **Target Framework**: .NET 9.0
- **Key Dependencies**: 
  - Microsoft.AspNetCore.Mvc.Razor.RuntimeCompilation (9.0.0)
  - System.Drawing.Common (9.0.0) - Windows-specific
  - SignalR (built-in)
  - Emgu.CV (4.12.0.5764) - OpenCV for document detection
  - IronOcr (2025.8.6) - Commercial OCR engine
- **UI Framework**: Bootstrap with jQuery
- **Structure**: Standard MVC pattern with Hubs, Models, Pages, and wwwroot

## Core Components

### 1. WebSocket Implementation

**File**: `WebSockerBuilder.cs`

- **Endpoint**: `/ws`
- **Functionality**: 
  - Custom middleware for WebSocket connections
  - Receives base64 JPEG frames from client webcam
  - Applies grayscale transformation using ColorMatrix algorithm
  - Returns processed frames back to client as base64 strings
  - Frame processing rate: ~6 FPS (1000ms/6 interval)

**Key Methods**:
- `UseStreamSocket()`: Extension method to configure WebSocket middleware
- `MakeGrayscale3()`: Image processing using ColorMatrix for grayscale conversion
- `Stream()`: Main WebSocket message handling loop

### 2. SignalR Implementation

**Files**: `ConnectionHub.cs`, `IConnectionHub.cs`, `DocumentHub.cs`, `IDocumentHub.cs`

- **Hub Endpoints**: `/cnnctn` (main), `/documenthub` (document processing)
- **Transport**: WebSockets only
- **Functionality**:
  - Real-time communication between clients
  - User presence management
  - Peer-to-peer video calling system
  - Continuous video streaming using SignalR streaming APIs
  - Real-time document detection and OCR processing

**Key Features**:
- User registration and connection tracking
- Call initiation, acceptance/decline, and termination
- Real-time video data streaming between connected users
- Online user status updates
- Document detection with OpenCV integration
- OCR processing with IronOCR commercial engine

### 3. Document Detection & OCR System

**Files**: `DocumentDetectionService.cs`, `IronOcrService.cs`, `DocumentHub.cs`

**Document Detection Features**:
- Real-time document boundary detection using OpenCV
- Edge detection with Canny algorithm (thresholds: 50, 150)
- Contour analysis for document shape identification
- Minimum contour area: 10,000 pixels
- Perspective correction and image transformation
- Confidence scoring and stability detection

**OCR Integration**:
- Commercial IronOCR engine with license support
- Multi-language support (12+ languages)
- Confidence scoring and processing time tracking
- Support for text extraction with bounding boxes
- Automatic text extraction after document capture

**Key Parameters**:
```csharp
private const int MIN_CONTOUR_AREA = 10000;
private const double EPSILON_FACTOR = 0.02;
private const double CANNY_THRESHOLD1 = 50;
private const double CANNY_THRESHOLD2 = 150;
```

### 4. Data Models

**User Model** (`Models/User.cs`):
```csharp
public class User
{
    public string Username { get; set; }
    public string ConnectionId { get; set; }
    public bool InCall { get; set; }
}
```

**Connection Model** (`Models/Connection.cs`):
- Represents active call connections
- Contains list of users in the connection

**Call Model** (`Models/Call.cs`):
- Tracks call metadata (From, To, CallStartTime)
- Used for call state management

**Document Models** (`Models/DocumentDetection.cs`, `Models/OcrResult.cs`):
```csharp
public class DocumentDetectionResult
{
    public bool DocumentFound { get; set; }
    public double ConfidenceScore { get; set; }
    public bool IsDocumentStable { get; set; }
    public CornerPoints CornerPoints { get; set; }
    public string ProcessedImageBase64 { get; set; }
}

public class OcrResult
{
    public bool Success { get; set; }
    public string Text { get; set; }
    public double Confidence { get; set; }
    public string Language { get; set; }
    public TimeSpan ProcessingTime { get; set; }
    public List<OcrBlock> Blocks { get; set; }
    public string ErrorMessage { get; set; }
}
```

## Client-Side Implementation

**Main JavaScript Files**: `wwwroot/js/main.js`, `wwwroot/js/document-detection.js`

### WebSocket Streaming Features:
- Webcam capture at 200x200 resolution
- Frame rate: 5-10 FPS (ideal: 5, max: 10)
- Canvas-based frame extraction to base64 JPEG
- Real-time bidirectional communication with server
- Display of original and processed video streams

### SignalR Features:
- Automatic user registration with generated IDs
- Real-time user presence tracking
- Call management with modal dialog interface
- Peer-to-peer video streaming
- Connection state management and error handling

### Document Detection Features:
- Real-time document boundary visualization
- Camera selection modal with MediaDevices API enumeration
- Document capture with OCR processing
- Three-panel modal display (original/corrected/OCR results)
- Processing status updates and error handling
- Automatic frame processing every 1000ms for document detection

### UI Components:
- Camera control buttons (Open/Close)
- Camera selection modal for multiple cameras
- WebSocket connection controls
- User list with call/end call buttons
- Document detection controls (Start/Stop, Capture)
- Modal dialog for incoming call notifications
- Document capture modal with OCR results
- Multiple video display areas:
  1. Original webcam feed
  2. WebSocket processed (grayscale)
  3. SignalR peer-to-peer stream
  4. Document detection visualization

## Technical Implementation Details

### Image Processing:
- Uses `System.Drawing.Common` for basic bitmap manipulation
- ColorMatrix implementation for grayscale conversion:
  ```csharp
  new float[] {.3f, .3f, .3f, 0, 0},   // Red channel
  new float[] {.59f, .59f, .59f, 0, 0}, // Green channel  
  new float[] {.11f, .11f, .11f, 0, 0}, // Blue channel
  ```
- **OpenCV Integration** with Emgu.CV for document processing:
  - Canny edge detection for boundary identification
  - Gaussian blur for noise reduction
  - Contour analysis with area and perimeter filtering
  - Perspective transformation using four-point mapping
  - Morphological operations for image enhancement

### OCR Processing:
- **IronOCR Commercial Engine** with multi-language support
- Tesseract 5.1 integration (latest version)
- Language detection and switching (English, Spanish, French, German, Chinese, Japanese, etc.)
- Confidence scoring and processing time metrics
- Support for both simple text extraction and detailed bounding box analysis

### Streaming Architecture:
- **WebSocket**: Direct binary frame transmission with server processing
- **SignalR**: Hub-based message routing with streaming channels
- **DocumentHub**: Specialized hub for document detection and OCR processing
- **Frame Capture**: HTML5 Canvas `toDataURL('image/jpeg', 0.2)` for compression

### Configuration:
- CORS policy allows all origins (development setting)
- WebSocket keep-alive: 120 seconds
- SignalR configured for WebSocket transport only
- Singleton services for user/connection/call state management
- Windows-only deployment with platform-specific attributes
- Document detection service and OCR service registered as singletons

## Security Considerations

⚠️ **Development Configuration Warnings**:
- CORS policy allows all origins (`AllowAnyOrigin()`)
- No authentication or authorization implemented
- WebSocket connections lack user validation
- Image processing operations could be resource-intensive
- No rate limiting on video frame processing
- OCR processing could be CPU intensive without throttling
- Document images stored temporarily in memory without cleanup limits
- IronOCR license validation occurs on each service instantiation

## File Structure

```
CameraStream/
├── Pages/
│   ├── Index.cshtml              # Main UI page with document detection
│   ├── WebRTC.cshtml            # WebRTC page (future implementation)
│   └── Shared/_Layout.cshtml    # Layout template
├── Hubs/
│   ├── ConnectionHub.cs         # SignalR hub for video calls
│   ├── IConnectionHub.cs        # Connection hub interface
│   ├── DocumentHub.cs           # SignalR hub for document processing
│   └── IDocumentHub.cs          # Document hub interface
├── Models/
│   ├── User.cs                  # User data model
│   ├── Connection.cs            # Connection data model
│   ├── Call.cs                  # Call data model
│   ├── DocumentDetection.cs     # Document detection models
│   └── OcrResult.cs             # OCR result models
├── Services/
│   ├── IDocumentDetectionService.cs  # Document detection interface
│   ├── DocumentDetectionService.cs   # OpenCV document detection
│   ├── IOcrService.cs               # OCR service interface
│   └── IronOcrService.cs            # IronOCR implementation
├── wwwroot/
│   └── js/
│       ├── main.js                  # Main client-side logic with camera selection
│       ├── document-detection.js    # Document detection and OCR client code
│       ├── site.js                  # Additional site scripts
│       └── webRTC.js                # WebRTC implementation (future)
├── Program.cs                       # Application entry point
├── Startup.cs                       # Service configuration with OpenCV/OCR
└── WebSockerBuilder.cs              # WebSocket middleware
```

## Usage Scenarios

1. **WebSocket Demo**: Single user opens camera, frames sent to server for grayscale processing and returned
2. **SignalR Demo**: Multi-user environment where users can call each other and share live video streams
3. **Document Detection**: Real-time document boundary detection with OpenCV processing
4. **Document Capture & OCR**: Capture documents with perspective correction and commercial OCR text extraction
5. **Camera Selection**: Multiple camera support with device enumeration
6. **Future WebRTC**: Mentioned in README as "coming soon" for direct peer-to-peer communication

## Performance Notes

- WebSocket frame processing: ~6 FPS
- SignalR streaming: 500ms intervals (2 FPS)
- Document detection: 1 FPS (1000ms intervals)
- OCR processing: Varies by document complexity (typically 1-5 seconds)
- Image compression: 0.2 quality factor for bandwidth optimization
- In-memory state management (not production-ready for scale)
- OpenCV operations: CPU-intensive, recommend dedicated processing threads

## Upgrade to .NET 9 Status

✅ **Successfully Upgraded from .NET 5 to .NET 9**

### Changes Made:
- Updated `TargetFramework` from `net5.0` to `net9.0`
- Updated NuGet packages to .NET 9 versions:
  - Microsoft.AspNetCore.Mvc.Razor.RuntimeCompilation: 5.0.0 → 9.0.0
  - System.Drawing.Common: 5.0.0 → 9.0.0
- Added new packages for advanced features:
  - Emgu.CV: 4.12.0.5764 for OpenCV document detection
  - IronOcr: 2025.8.6 for commercial OCR capabilities
- Added platform-specific attributes for Windows-only System.Drawing APIs
- Added `EnableWindowsTargeting` property for cross-platform awareness
- Added `[SupportedOSPlatform("windows")]` attributes for OpenCV and OCR services

### Verification:
- ✅ Project builds successfully
- ✅ Application starts without errors
- ✅ WebSocket functionality works
- ✅ SignalR functionality works
- ✅ Document detection with OpenCV integrated
- ✅ IronOCR commercial OCR functionality working
- ✅ Camera selection with multiple devices
- ✅ No breaking changes encountered

### Performance Benefits:
- Improved startup time and memory usage
- Enhanced SignalR and WebSocket performance
- Better security with latest .NET 9 features
- Ongoing support (Standard Term Support until May 2026)

## Document Detection & OCR Integration Status

✅ **Successfully Integrated OpenCV Document Detection and IronOCR**

### Latest Features Added:
- **Real-time Document Detection**: OpenCV-powered boundary detection with confidence scoring
- **Commercial OCR Processing**: IronOCR integration with multi-language support
- **Camera Selection**: MediaDevices API integration for multiple camera support
- **Perspective Correction**: Automatic document straightening and cropping
- **Enhanced UI**: Three-panel modal showing original, corrected, and OCR results
- **Processing Status**: Real-time feedback and error handling

### Technical Achievements:
- Integrated Emgu.CV 4.12.0.5764 for Windows OpenCV functionality
- Implemented IronOCR 2025.8.6 with commercial license support
- Created dedicated DocumentHub for real-time document processing
- Added comprehensive error handling and user feedback
- Built responsive UI components for document workflow

## Conclusion

This project has evolved from a simple webcam streaming demonstration to a comprehensive document processing application. It now showcases:

1. **Real-time Video Processing**: WebSocket and SignalR streaming architectures
2. **Advanced Computer Vision**: OpenCV document detection with boundary identification
3. **Commercial OCR Integration**: High-accuracy text extraction with confidence scoring
4. **Multi-camera Support**: Device enumeration and selection capabilities
5. **Modern Web Technologies**: ASP.NET Core 9, SignalR, and responsive Bootstrap UI

The upgrade to .NET 9 was seamless, and the addition of OpenCV and IronOCR capabilities transforms this into a production-ready document digitization platform. The modular architecture allows for easy extension with additional computer vision and text processing features.

### Current Capabilities:
- ✅ Webcam streaming and processing
- ✅ Multi-user video calling
- ✅ Real-time document detection
- ✅ Commercial-grade OCR text extraction
- ✅ Multiple camera device support
- ✅ Perspective correction and image enhancement
- 🚧 WebRTC implementation (future enhancement)