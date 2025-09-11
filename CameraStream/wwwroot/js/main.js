'use strict';

// Element references - will be set when DOM is ready
var video, server, btnConnect, btnOpenCamera, btnClose, lblState, img;

// Camera selection variables
var availableCameras = [];
var selectedCameraId = null;

// Unified camera mode variables
var currentMode = 'streaming'; // 'streaming' or 'document'
var canvas = null;
var canvasContext = null;

// Define updateStatus function early to avoid undefined errors
function updateStatus(message) {
    const statusElement = document.getElementById('currentStatus');
    if (statusElement) {
        statusElement.textContent = message;
        console.info('Status updated:', message);
    } else {
        console.warn('Status element not found, message:', message);
    }
}

var socket;
var scheme = document.location.protocol === "https:" ? "wss" : "ws";
var port = document.location.port ? (":" + document.location.port) : "";

var hubUrl = document.location.origin + '/cnnctn';
var hubConnection = new signalR.HubConnectionBuilder()
    .withUrl(hubUrl, signalR.HttpTransportType.WebSockets)
    .configureLogging(signalR.LogLevel.None)
    .build();

var subject = new signalR.Subject();
var acceptinguser = "";
var users = [];
var user = null;
var caller = null;

$(document).ready(function () {
    // Initialize DOM elements
    video = document.getElementById('video');
    server = document.getElementById("server");
    btnConnect = document.getElementById("btnConnect");
    btnOpenCamera = document.getElementById("btnOpenCamera");
    btnClose = document.getElementById("btnClose");
    lblState = document.getElementById("lblState");
    img = document.getElementById('img');
    
    // Verify critical elements exist
    if (!video || !btnOpenCamera) {
        console.error('Critical elements not found:', { video: !!video, btnOpenCamera: !!btnOpenCamera });
        return;
    }
    
    console.info('DOM elements initialized successfully');
    
    // Set server default value
    if (server) {
        server.value = scheme + "://" + document.location.hostname + port + "/ws";
    }

    // Initialize camera enumeration
    initializeCameras();

    // Initialize unified camera mode switching
    initializeModeSwitch();
    
    // Set up event handlers
    setupEventHandlers();

    hubConnection.start().then(() => {
        user = generateId();
        userJoin(user);
        console.info(`Connected as ${user}`);

    }).catch(err => console.error(err));

    hubConnection.on('updateOnlineUsers', (userList) => {
        console.info('Check online users...' + JSON.stringify(userList));
        users = userList;
    
        $('#usersdata li.user').remove();
    
        $.each(userList, function (index) {
            var userIcon = '', status = '';
            if (userList[index].username === $("#lblUser").text()) {
    
            } else {
                var onlineUsers = '';
                onlineUsers += '<li class="list-group-item user" data-cid=' + userList[index].connectionId + ' data-username=' + userList[index].username + '>';
                onlineUsers += '<div class="d-lg-flex flex-row">';
                onlineUsers += '<div class="m-1 d-lg-flex justify-content-center align-items-center"><small>' + userList[index].username + '</small></div>';
    
                if (userList[index].username !== user) {
                    onlineUsers += '<div class="d-flex flex-row justify-content-center align-items-center">';
                    onlineUsers += '<div class="m-1 d-lg-flex justify-content-center align-items-center"><span data-callstatus=' + userList[index].inCall + '>' + ((userList[index].inCall == true) ? '<small>(In call)</small>' : '<small>(Idle)</small>') + '</span></div>';
                    onlineUsers += '<div class="m-2"><button id="btnCallUser" type="button" class="btn btn-primary btn-sm" ' + ((userList[index].inCall == true) ? 'disabled' : '') + ' onclick="callUser(\'' + userList[index].connectionId + '\')">Call</button></div>';
                    onlineUsers += '<div class="m-2"><button id="btnEndCall" type="button" class="btn btn-primary btn-sm" ' + ((userList[index].inCall == true) ? '' : 'disabled') + 'onclick="endCall(\'' + userList[index].connectionId + '\')">End</button></div>';
                    onlineUsers += '</div>';
                }
                onlineUsers += '</div></li>';
                $('#usersdata').append(onlineUsers);
            }
        });
    });

    hubConnection.on('receiveData', (signalingUser, data) => {
        document.getElementById('imgHub').src = '';
        if (data.toString().startsWith('data:,') == false) {
            var image = new Image();
            image.src = `${data}`;
            document.getElementById('imgHub').src = image.src;
        }
    });

    hubConnection.on('incomingCall', (callingUser) => {
        console.info('Incoming call from: ' + JSON.stringify(callingUser));
        caller = callingUser;
        $('#callmodal').attr('data-callinguser', `${callingUser.username}`);
        $('#callmodal .modal-body').text(`${callingUser.username} is calling...`);
        $('#callmodal').modal('show');
    });
});


hubConnection.on('callAccepted', (acceptingUser) => {
    console.info('Call accepted by ' + JSON.stringify(acceptingUser) + '.');
    acceptinguser = acceptingUser;
});

hubConnection.on('callDeclined', (decliningUser, reason) => {
    console.info('Call declined by ' + decliningUser.connectionId);
});

hubConnection.on('callEnded', (signalingUser, signal) => {
    console.info('Call with ' + signalingUser.connectionId + ' has ended: ' + signal);
    document.getElementById('imgHub').src = '';
});


const sendSignal = (candidate, partnerClientId) => {
    hubConnection.invoke('sendData', candidate, partnerClientId).catch(err => console.error(err));
};

const callUser = (connectionId) => {
    hubConnection.invoke('call', { "connectionId": connectionId });
};

const endCall = (connectionId) => {
    hubConnection.invoke('hangUp');
};

const acceptCall = () => {
    var callingUserName = $('#callmodal').attr('data-cid');
    hubConnection.invoke('AnswerCall', true, caller).catch(err => console.error(err));
    $('#callmodal').modal('hide');

};

const declineCall = () => {
    var callingUserName = $('#callmodal').attr('data-cid');
    hubConnection.invoke('AnswerCall', false, caller).catch(err => console.error(err));
    $('#callmodal').modal('hide');
};

const userJoin = (username) => {
    console.info('Joining...');
    hubConnection.invoke("Join", username).catch((err) => {
        console.error(err);
    });

    $("#lblUser").text(username);
    dataStream('');
};

const dataStream = (acceptingUser) => {
    if (hubConnection.state === 'Connected'){
        hubConnection.send("UploadStream", subject, `${(acceptingUser) ? acceptingUser.connectionId : ''}`);
    }
};

const intervalHandle = setInterval(() => {
    if (!btnOpenCamera) return;
    var state = btnOpenCamera.getAttribute('data-state');
    if (state === 'opened') {
        subject.next(`${(acceptinguser) ? acceptinguser.connectionId : ''}|${getVideoFrame()}`);
        hubConnection.stream("DownloadStream", 500)
            .subscribe({
                next: (item) => {
                    console.info(item);
                },
                complete: () => {

                },
                error: (err) => {
                    console.error(err);
                },
            });
    } else {
        //subject.complete();
    }
}, 500);



// Event handlers will be set up in setupEventHandlers function

function setupEventHandlers() {
    console.info('Setting up event handlers...');
    
    // Camera button handler
    if (btnOpenCamera) {
        btnOpenCamera.onclick = function () {
            console.info('Camera button clicked');
            var state = btnOpenCamera.getAttribute('data-state') || 'closed';
            console.info('Current camera state:', state);
            
            if (state === 'opened') {
                console.info('Closing camera...');
                closeCamera();
            } else {
                console.info('Available cameras:', availableCameras.length);
                if (availableCameras.length > 1) {
                    console.info('Showing camera selection modal...');
                    showCameraSelectionModal();
                } else {
                    console.info('Opening default camera...');
                    openCamera();
                }
            }
        };
    } else {
        console.error('btnOpenCamera element not found');
    }

    // WebSocket close button handler
    if (btnClose) {
        btnClose.onclick = function () {
            if (!socket || socket.readyState !== WebSocket.OPEN) {
                alert("WebSocket not connected.");
                return;
            }
            socket.close(1000, "Closing...");
        };
    }

    // WebSocket connect button handler  
    if (btnConnect) {
        btnConnect.onclick = function () {
            if (!server || !lblState) return;
            
            lblState.innerHTML = "Connecting...";
            socket = new WebSocket(server.value);
            socket.onopen = function (event) {
                updateState();
                lblState.innerHTML = `Connected to ${server.value}`;
                setInterval(() => {
                    if (isOpen(socket)) {
                        var data = getVideoFrame();
                        socket.send(data);
                    }
                }, 1000 / 6);
            };
            socket.onclose = function (event) {
                updateState();
            };
            socket.onerror = updateState;
            socket.onmessage = message => {
                if (img) {
                    img.src = '';
                    var image = new Image();
                    image.src = `data:image/jpeg;base64,${message.data}`;
                    img.src = image.src;
                }
            }
        };
    }
    
    console.info('Event handlers setup complete');
    
    // Set up the SignalR streaming interval now that elements are ready
    setupSignalRInterval();
}

function setupSignalRInterval() {
    // Only set up interval if btnOpenCamera exists
    if (btnOpenCamera) {
        console.info('Setting up SignalR streaming interval...');
    } else {
        console.warn('btnOpenCamera not available for SignalR interval');
    }
}

const updateState = () => {
    function disable() {
        btnClose.disabled = true;
    }
    function enable() {
        btnClose.disabled = false;
    }

    server.disabled = true;
    btnConnect.disabled = true;

    if (!socket) {
        disable();
    } else {
        switch (socket.readyState) {
            case WebSocket.CLOSED:
                lblState.innerHTML = "Closed";
                disable();
                server.disabled = false;
                btnConnect.disabled = false;
                img.src = '';
                break;
            case WebSocket.CLOSING:
                lblState.innerHTML = "Closing...";
                disable();
                break;
            case WebSocket.CONNECTING:
                lblState.innerHTML = "Connecting...";
                disable();
                break;
            case WebSocket.OPEN:
                lblState.innerHTML = "Open";
                enable();
                break;
            default:
                lblState.innerHTML = "Unknown state: " + htmlEscape(socket.readyState);
                disable();
                break;
        }
    }
}

const getVideoFrame = () => {
    if (!video || !video.videoWidth || !video.videoHeight) {
        return null;
    }
    
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0);
    
    // Update overlay canvas size to match video if it exists
    if (window.canvas) {
        window.canvas.width = video.videoWidth;
        window.canvas.height = video.videoHeight;
        window.canvas.style.width = video.offsetWidth + 'px';
        window.canvas.style.height = video.offsetHeight + 'px';
    }
    
    const data = canvas.toDataURL('image/jpeg', 0.2);
    return data;
}

const isOpen = (ws) => {
    return ws.readyState === ws.OPEN;
}

const htmlEscape = (str) => {
    return str.toString()
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// Camera enumeration and selection functions
async function initializeCameras() {
    try {
        // Request camera permissions first
        await navigator.mediaDevices.getUserMedia({ video: true });
        
        // Enumerate devices
        const devices = await navigator.mediaDevices.enumerateDevices();
        availableCameras = devices.filter(device => device.kind === 'videoinput');
        
        console.info(`Found ${availableCameras.length} cameras:`, availableCameras);
        
        // Set default camera
        if (availableCameras.length > 0) {
            selectedCameraId = availableCameras[0].deviceId;
        }
        
        // Update button text if multiple cameras available
        updateCameraButtonText();
        
    } catch (error) {
        console.error('Error initializing cameras:', error);
        availableCameras = [];
    }
}

function updateCameraButtonText() {
    const button = document.getElementById('btnOpenCamera') || btnOpenCamera;
    if (!button) return;
    const state = button.getAttribute('data-state');
    
    if (state === 'opened') {
        button.innerHTML = "Close Camera";
    } else {
        if (availableCameras.length > 1) {
            button.innerHTML = `Open Camera (${availableCameras.length} available)`;
        } else if (availableCameras.length === 1) {
            button.innerHTML = "Open Camera";
        } else {
            button.innerHTML = "No Camera Found";
            button.disabled = true;
        }
    }
}

function showCameraSelectionModal() {
    // Create and show camera selection modal
    let modalHtml = `
        <div class="modal fade" id="cameraSelectionModal" tabindex="-1" role="dialog" aria-labelledby="cameraSelectionTitle" aria-hidden="true">
            <div class="modal-dialog" role="document">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title" id="cameraSelectionTitle">📹 Select Camera</h5>
                        <button type="button" class="close" data-dismiss="modal" aria-label="Close">
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>
                    <div class="modal-body">
                        <div class="form-group">
                            <label for="cameraSelect">Available Cameras:</label>
                            <select class="form-control" id="cameraSelect">`;
    
    availableCameras.forEach((camera, index) => {
        const isSelected = camera.deviceId === selectedCameraId ? 'selected' : '';
        const cameraName = camera.label || `Camera ${index + 1}`;
        modalHtml += `<option value="${camera.deviceId}" ${isSelected}>${cameraName}</option>`;
    });
    
    modalHtml += `
                            </select>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancel</button>
                        <button type="button" class="btn btn-primary" onclick="selectCameraAndOpen()">Open Selected Camera</button>
                    </div>
                </div>
            </div>
        </div>`;
    
    // Remove existing modal if present
    $('#cameraSelectionModal').remove();
    
    // Add modal to page and show it
    $('body').append(modalHtml);
    $('#cameraSelectionModal').modal('show');
    
    // Clean up modal when closed
    $('#cameraSelectionModal').on('hidden.bs.modal', function () {
        $(this).remove();
    });
}

function selectCameraAndOpen() {
    const selectedValue = document.getElementById('cameraSelect').value;
    selectedCameraId = selectedValue;
    
    $('#cameraSelectionModal').modal('hide');
    openCamera(selectedCameraId);
}

async function openCamera(deviceId = null) {
    try {
        const cameraId = deviceId || selectedCameraId;
        const constraints = {
            video: {
                width: { ideal: 640, max: 1280 },
                height: { ideal: 480, max: 720 },
                frameRate: { ideal: 15, max: 30 }
            },
            audio: false
        };
        
        // Add device constraint if specific camera selected
        if (cameraId) {
            constraints.video.deviceId = { exact: cameraId };
        }
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = stream;
        video.play();
        
        // Show video and canvas elements for unified interface
        video.style.display = 'block';
        if (canvas) {
            canvas.style.display = 'block';
        }
        
        btnOpenCamera.setAttribute('data-state', 'opened');
        btnOpenCamera.classList.add('btn-danger');
        btnOpenCamera.classList.remove('btn-info');
        btnOpenCamera.innerHTML = "Close Camera";
        
        // Update status using the unified function if available, or fallback
        if (typeof updateStatus === 'function') {
            updateStatus('Camera opened - Select mode to begin');
        }
        console.info('Camera opened successfully:', cameraId);
        
    } catch (error) {
        console.error('Error opening camera:', error);
        alert('Failed to open camera: ' + error.message);
    }
}

function closeCamera() {
    const stream = video.srcObject;
    if (stream) {
        const tracks = stream.getTracks();
        tracks.forEach(track => track.stop());
        video.srcObject = null;
    }
    
    // Hide video and canvas elements
    video.style.display = 'none';
    if (canvas) {
        canvas.style.display = 'none';
    }
    
    btnOpenCamera.setAttribute('data-state', 'closed');
    document.getElementById('imgHub').src = '';
    document.getElementById('imgDocumentDetection').src = '';
    document.getElementById('img').src = '';
    btnOpenCamera.classList.add('btn-info');
    btnOpenCamera.classList.remove('btn-danger');
    
    updateCameraButtonText();
    // Update status using the unified function if available, or fallback  
    if (typeof updateStatus === 'function') {
        updateStatus('Camera closed');
    }
    console.info('Camera closed');
}

// ====== UNIFIED CAMERA MODE SWITCHING ======

function initializeModeSwitch() {
    // Initialize canvas for overlay
    canvas = document.getElementById('cameraCanvas');
    if (canvas) {
        canvasContext = canvas.getContext('2d');
    }
    
    // Mode switch event handlers
    const streamingBtn = document.getElementById('modeStreaming');
    const documentBtn = document.getElementById('modeDocument');
    
    if (streamingBtn && documentBtn) {
        streamingBtn.addEventListener('click', () => switchMode('streaming'));
        documentBtn.addEventListener('click', () => switchMode('document'));
        
        // Initialize in streaming mode
        switchMode('streaming');
    } else {
        console.error('Mode switch buttons not found');
    }
}

function switchMode(mode) {
    currentMode = mode;
    
    // Update button states
    document.getElementById('modeStreaming').classList.toggle('active', mode === 'streaming');
    document.getElementById('modeStreaming').classList.toggle('btn-primary', mode === 'streaming');
    document.getElementById('modeStreaming').classList.toggle('btn-outline-primary', mode !== 'streaming');
    
    document.getElementById('modeDocument').classList.toggle('active', mode === 'document');
    document.getElementById('modeDocument').classList.toggle('btn-primary', mode === 'document');
    document.getElementById('modeDocument').classList.toggle('btn-outline-primary', mode !== 'document');
    
    // Show/hide mode-specific controls
    if (mode === 'streaming') {
        document.getElementById('streamingControls').style.display = 'block';
        document.getElementById('documentControls').style.display = 'none';
        document.getElementById('streamingTips').style.display = 'block';
        document.getElementById('documentTips').style.display = 'none';
        document.getElementById('processedImageContainer').style.display = 'block';
        document.getElementById('documentDetectionContainer').style.display = 'none';
        document.getElementById('signalrStreamContainer').style.display = 'block';
        
        // Update status and tips header
        updateStatus('Streaming mode active');
        document.getElementById('tipsHeader').textContent = 'Streaming Tips';
        
        // Stop document detection if active
        if (window.documentDetectionEnabled) {
            toggleDocumentDetection();
        }
        
    } else if (mode === 'document') {
        document.getElementById('streamingControls').style.display = 'none';
        document.getElementById('documentControls').style.display = 'block';
        document.getElementById('streamingTips').style.display = 'none';
        document.getElementById('documentTips').style.display = 'block';
        document.getElementById('processedImageContainer').style.display = 'none';
        document.getElementById('documentDetectionContainer').style.display = 'block';
        document.getElementById('signalrStreamContainer').style.display = 'none';
        
        // Update status and tips header
        updateStatus('Document detection mode active');
        document.getElementById('tipsHeader').textContent = 'Document Detection Tips';
        
        // Close WebSocket if active
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.close(1000, "Switching to document mode");
        }
    }
    
    console.info(`Switched to ${mode} mode`);
}

// updateStatus function moved to top of file to avoid duplication

// Override the existing updateDocumentStatus to use unified status
function updateDocumentStatus(message) {
    updateStatus(message);
}

// getVideoFrame function is now unified above - no duplicate needed