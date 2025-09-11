'use strict';

// Document detection specific variables
var documentHubConnection;
var documentDetectionEnabled = false;
var lastDetectionResult = null;
var documentCaptureCallback = null;

// Initialize document detection hub connection
function initializeDocumentHub() {
    var documentHubUrl = document.location.origin + '/documenthub';
    documentHubConnection = new signalR.HubConnectionBuilder()
        .withUrl(documentHubUrl, signalR.HttpTransportType.WebSockets)
        .configureLogging(signalR.LogLevel.None)
        .build();

    // Document detection event handlers
    documentHubConnection.on('receiveDocumentDetection', (signalingUser, detectionResult) => {
        console.info('Document detection result:', detectionResult);
        lastDetectionResult = detectionResult;
        
        if (detectionResult.documentFound) {
            displayDocumentVisualization(detectionResult);
            const confidence = Math.round(detectionResult.confidenceScore * 100);
            const stable = detectionResult.isDocumentStable ? 'STABLE' : 'UNSTABLE';
            updateDocumentStatus(`Document detected! Confidence: ${confidence}% (${stable})`);
            
            console.info(`Document stability: ${detectionResult.isDocumentStable}, confidence: ${detectionResult.confidenceScore}`);
            
            // Show capture button if document is stable OR always show for testing
            // For now, show button whenever document is found to ensure functionality
            toggleCaptureButton(detectionResult.documentFound);
        } else {
            updateDocumentStatus('No document detected');
            toggleCaptureButton(false);
        }
        
        // Update document boundary overlay
        if (detectionResult.processedImageBase64) {
            document.getElementById('imgDocumentDetection').src = `data:image/jpeg;base64,${detectionResult.processedImageBase64}`;
        }
    });

    documentHubConnection.on('documentCaptured', (user, captureResult) => {
        console.info('Document captured:', captureResult);
        
        // Display captured document with OCR results
        if (captureResult.correctedImage) {
            displayCapturedDocumentWithOcr(captureResult);
        }
        
        const ocrStatus = captureResult.ocrResult?.success 
            ? `OCR extracted ${captureResult.ocrResult.text?.length || 0} characters` 
            : 'OCR processing failed';
        
        updateDocumentStatus(`Document captured! ${ocrStatus}`);
        
        if (documentCaptureCallback) {
            documentCaptureCallback(captureResult);
        }
    });

    documentHubConnection.on('documentCaptureError', (errorMessage) => {
        console.error('Document capture error:', errorMessage);
        updateDocumentStatus(`Capture Error: ${errorMessage}`);
    });

    documentHubConnection.on('documentProcessingError', (errorMessage) => {
        console.error('Document processing error:', errorMessage);
        updateDocumentStatus(`Processing Error: ${errorMessage}`);
    });

    // Start the connection
    documentHubConnection.start().then(() => {
        console.info('Document hub connected');
        var user = generateId();
        documentHubConnection.invoke("Join", user).then(() => {
            console.info(`Joined document hub as ${user}`);
        });
    }).catch(err => {
        console.error('Document hub connection error:', err);
    });
}

// Enable/disable document detection
function toggleDocumentDetection() {
    documentDetectionEnabled = !documentDetectionEnabled;
    var button = document.getElementById('btnToggleDocumentDetection');
    
    if (documentDetectionEnabled) {
        button.textContent = 'Stop Document Detection';
        button.classList.remove('btn-success');
        button.classList.add('btn-danger');
        updateDocumentStatus('Document detection enabled');
    } else {
        button.textContent = 'Start Document Detection';
        button.classList.remove('btn-danger');
        button.classList.add('btn-success');
        updateDocumentStatus('Document detection disabled');
        toggleCaptureButton(false);
    }
}

// Process document detection on video frame
function processDocumentFrame() {
    if (!documentDetectionEnabled || !documentHubConnection || documentHubConnection.state !== 'Connected') {
        return;
    }

    var frameData = getVideoFrame();
    if (frameData) {
        documentHubConnection.invoke('ProcessDocumentFrame', frameData, '')
            .catch(err => console.error('Error processing document frame:', err));
    }
}

// Capture document
function captureDocument(callback) {
    if (!documentHubConnection || documentHubConnection.state !== 'Connected') {
        console.error('Document hub not connected');
        return;
    }

    documentCaptureCallback = callback;
    var frameData = getVideoFrame();
    
    if (frameData) {
        updateDocumentStatus('Capturing document...');
        documentHubConnection.invoke('CaptureDocument', frameData, '')
            .catch(err => {
                console.error('Error capturing document:', err);
                updateDocumentStatus(`Capture Error: ${err.message}`);
            });
    }
}

// Display document visualization
function displayDocumentVisualization(detectionResult) {
    // This could draw corner points or boundaries on a canvas overlay
    // For now, we'll just use the processed image from the server
}

// Display captured document with OCR results
function displayCapturedDocumentWithOcr(captureResult) {
    var modal = document.getElementById('documentModal');
    var originalImg = document.getElementById('originalDocumentImg');
    var correctedImg = document.getElementById('correctedDocumentImg');
    var ocrText = document.getElementById('ocrText');
    var ocrInfo = document.getElementById('ocrInfo');
    
    originalImg.src = captureResult.originalImage;
    correctedImg.src = `data:image/jpeg;base64,${captureResult.correctedImage}`;
    
    // Display OCR results
    if (captureResult.ocrResult && captureResult.ocrResult.success) {
        ocrText.value = captureResult.ocrResult.text || '';
        const confidence = Math.round((captureResult.ocrResult.confidence || 0) * 100);
        const processingTime = captureResult.ocrResult.processingTime || '';
        ocrInfo.innerHTML = `
            <strong>OCR Results:</strong><br>
            Confidence: ${confidence}%<br>
            Processing Time: ${processingTime}<br>
            Characters: ${captureResult.ocrResult.text?.length || 0}<br>
            Language: ${captureResult.ocrResult.language || 'en'}<br>
            License: ${captureResult.licenseStatus || 'Unknown'}
        `;
    } else {
        ocrText.value = 'OCR processing failed';
        ocrInfo.innerHTML = `<strong>OCR Error:</strong><br>${captureResult.ocrResult?.errorMessage || 'Unknown error'}`;
    }
    
    // Show the modal
    $('#documentModal').modal('show');
}

// Legacy function for backward compatibility
function displayCapturedDocument(captureResult) {
    displayCapturedDocumentWithOcr(captureResult);
}

// Update document detection status
function updateDocumentStatus(message) {
    var statusElement = document.getElementById('documentStatus');
    if (statusElement) {
        statusElement.textContent = message;
    }
}

// Toggle capture button visibility
function toggleCaptureButton(show) {
    var button = document.getElementById('btnCaptureDocument');
    if (button) {
        button.style.display = show ? 'inline-block' : 'none';
    }
}

// Auto-process frames for document detection
setInterval(() => {
    if (documentDetectionEnabled) {
        processDocumentFrame();
    }
}, 1000); // Process every second for document detection

// Initialize on page load
$(document).ready(function() {
    // Add small delay to ensure other components are loaded
    setTimeout(initializeDocumentHub, 1000);
});