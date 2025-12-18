
// Real-time GPS tracking and field boundary mapping

class FieldMappingSystem {
    constructor() {
        this.map = null;
        this.currentLocation = null;
        this.currentMarker = null;
        this.gpsWatchId = null;
        this.isTracking = false;
        this.isSatelliteView = false;
        this.drawingMode = false;
        this.currentPolygon = null;
        this.polygonPoints = [];
        this.tempMarkers = [];
        this.savedFields = JSON.parse(localStorage.getItem('savedFields')) || [];
        this.websocket = null;
        this.userId = 'user_' + Math.random().toString(36).substr(2, 9);
        this.onlineUsers = new Map();
    }

    init() {
        this.initializeMap();
        this.bindEvents();
        this.connectWebSocket();
        this.loadSavedFields();
    }

    initializeMap() {
        // Initialize map centered on NIT Silchar (approximately)
        this.map = L.map('field-map').setView([24.7271, 92.7789], 15);

        // Default tile layer - OpenStreetMap
        this.osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(this.map);

        // Satellite tile layer - Esri World Imagery
        this.satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri, Maxar, GeoEye, Earthstar Geographics, CNES/Airbus DS, USDA, USGS, AeroGRID, IGN, and the GIS User Community'
        });

        // Add custom controls
        this.addMapControls();

        // Bind map click events for polygon drawing
        this.map.on('click', (e) => this.onMapClick(e));
    }

    addMapControls() {
        // Custom control for drawing mode
        const drawControl = L.control({position: 'topright'});
        drawControl.onAdd = () => {
            const div = L.DomUtil.create('div', 'leaflet-control-draw');
            div.innerHTML = `
                <button id="start-drawing" class="leaflet-control-button" title="Start Drawing Field">
                    <i class="fas fa-draw-polygon"></i>
                </button>
                <button id="clear-drawing" class="leaflet-control-button" title="Clear Drawing">
                    <i class="fas fa-trash"></i>
                </button>
            `;
            return div;
        };
        drawControl.addTo(this.map);

        // Bind drawing control events
        document.getElementById('start-drawing')?.addEventListener('click', () => {
            this.toggleDrawingMode();
        });

        document.getElementById('clear-drawing')?.addEventListener('click', () => {
            this.clearCurrentDrawing();
        });
    }

    bindEvents() {
        // GPS control button
        document.getElementById('start-location-btn')?.addEventListener('click', () => {
            this.toggleGPSTracking();
        });

        // Satellite toggle button
        document.getElementById('toggle-satellite-btn')?.addEventListener('click', () => {
            this.toggleSatelliteView();
        });

        // Save field button
        document.getElementById('save-field-btn')?.addEventListener('click', () => {
            this.saveCurrentField();
        });

        // Field save form
        document.getElementById('field-save-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleFieldSave();
        });

        // Close save modal
        document.getElementById('close-save-modal')?.addEventListener('click', () => {
            document.getElementById('field-save-modal').style.display = 'none';
        });

        document.getElementById('cancel-save-btn')?.addEventListener('click', () => {
            document.getElementById('field-save-modal').style.display = 'none';
        });
    }

    toggleGPSTracking() {
        if (!this.isTracking) {
            this.startGPSTracking();
        } else {
            this.stopGPSTracking();
        }
    }

    startGPSTracking() {
        if (!navigator.geolocation) {
            this.showNotification('GPS not supported by this browser', 'error');
            return;
        }

        const options = {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 1000
        };

        // Get initial position
        navigator.geolocation.getCurrentPosition(
            (position) => {
                this.onLocationUpdate(position);
                this.showNotification('GPS enabled successfully', 'success');
            },
            (error) => {
                this.onLocationError(error);
            },
            options
        );

        // Start continuous tracking
        this.gpsWatchId = navigator.geolocation.watchPosition(
            (position) => this.onLocationUpdate(position),
            (error) => this.onLocationError(error),
            options
        );

        this.isTracking = true;
        this.updateGPSStatus('active', 'Active');
        
        // Update button
        const btn = document.getElementById('start-location-btn');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-location-dot"></i> Stop GPS';
            btn.classList.remove('btn-primary');
            btn.classList.add('btn-secondary');
        }
    }

    stopGPSTracking() {
        if (this.gpsWatchId) {
            navigator.geolocation.clearWatch(this.gpsWatchId);
            this.gpsWatchId = null;
        }

        this.isTracking = false;
        this.updateGPSStatus('inactive', 'Disabled');
        
        // Update button
        const btn = document.getElementById('start-location-btn');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-location-dot"></i> Start GPS';
            btn.classList.remove('btn-secondary');
            btn.classList.add('btn-primary');
        }

        this.showNotification('GPS tracking stopped', 'info');
    }

    onLocationUpdate(position) {
        const { latitude, longitude, accuracy } = position.coords;
        
        this.currentLocation = {
            lat: latitude,
            lng: longitude,
            accuracy: accuracy,
            timestamp: new Date().toISOString()
        };

        // Update current user marker
        if (this.currentMarker) {
            this.currentMarker.setLatLng([latitude, longitude]);
        } else {
            this.currentMarker = L.marker([latitude, longitude], {
                icon: L.divIcon({
                    className: 'current-user-marker',
                    iconSize: [24, 24],
                    html: '<i class="fas fa-location-arrow"></i>'
                })
            }).addTo(this.map);
            
            // Center map on first location
            this.map.setView([latitude, longitude], 18);
        }

        // Update accuracy display
        this.updateAccuracyDisplay(accuracy);

        // Broadcast location to other users
        this.broadcastLocation();
    }

    onLocationError(error) {
        let message = 'Location error: ';
        switch (error.code) {
            case error.PERMISSION_DENIED:
                message += 'Permission denied. Please allow location access.';
                break;
            case error.POSITION_UNAVAILABLE:
                message += 'Location information unavailable.';
                break;
            case error.TIMEOUT:
                message += 'Location request timed out.';
                break;
        }
        
        this.showNotification(message, 'error');
        this.updateGPSStatus('inactive', 'Error');
    }

    updateGPSStatus(status, text) {
        const statusElement = document.getElementById('gps-status');
        const textElement = document.getElementById('gps-status-text');
        
        if (statusElement && textElement) {
            statusElement.className = `status-indicator ${status}`;
            textElement.textContent = text;
        }
    }

    updateAccuracyDisplay(accuracy) {
        const accuracyElement = document.getElementById('accuracy-text');
        if (accuracyElement) {
            accuracyElement.textContent = `±${Math.round(accuracy)}m`;
        }
    }

    toggleSatelliteView() {
        if (this.isSatelliteView) {
            this.map.removeLayer(this.satelliteLayer);
            this.map.addLayer(this.osmLayer);
            document.getElementById('toggle-satellite-btn').innerHTML = 
                '<i class="fas fa-satellite"></i> Satellite View';
        } else {
            this.map.removeLayer(this.osmLayer);
            this.map.addLayer(this.satelliteLayer);
            document.getElementById('toggle-satellite-btn').innerHTML = 
                '<i class="fas fa-map"></i> Street View';
        }
        this.isSatelliteView = !this.isSatelliteView;
    }

    toggleDrawingMode() {
        this.drawingMode = !this.drawingMode;
        
        const btn = document.getElementById('start-drawing');
        if (this.drawingMode) {
            btn.innerHTML = '<i class="fas fa-stop"></i>';
            btn.style.background = '#dc3545';
            this.showNotification('Click on map to draw field boundary', 'info');
        } else {
            btn.innerHTML = '<i class="fas fa-draw-polygon"></i>';
            btn.style.background = '#3fa849';
        }
    }

    onMapClick(e) {
        if (!this.drawingMode) return;

        const { lat, lng } = e.latlng;
        this.polygonPoints.push([lat, lng]);

        // Add marker for this point
        const marker = L.marker([lat, lng], {
            icon: L.divIcon({
                className: 'field-point-marker',
                iconSize: [12, 12],
                html: '<div style="background: #3fa849; border: 2px solid white; border-radius: 50%; width: 100%; height: 100%;"></div>'
            })
        }).addTo(this.map);
        
        this.tempMarkers.push(marker);

        // Draw lines between points
        if (this.polygonPoints.length > 1) {
            const polyline = L.polyline(this.polygonPoints, {
                color: '#3fa849',
                weight: 3,
                opacity: 0.8
            }).addTo(this.map);
            this.tempMarkers.push(polyline);
        }

        // Create polygon if we have at least 3 points
        if (this.polygonPoints.length >= 3) {
            if (this.currentPolygon) {
                this.map.removeLayer(this.currentPolygon);
            }
            
            this.currentPolygon = L.polygon(this.polygonPoints, {
                color: '#3fa849',
                fillColor: '#3fa849',
                fillOpacity: 0.2,
                weight: 3
            }).addTo(this.map);

            // Calculate and display area
            const area = this.calculatePolygonArea(this.polygonPoints);
            this.updateFieldInfo(area);

            // Enable save button
            document.getElementById('save-field-btn').disabled = false;
        }
    }

    calculatePolygonArea(points) {
        // Use Leaflet's built-in method for accurate geodesic area calculation
        const polygon = L.polygon(points);
        const bounds = polygon.getBounds();
        
        // Approximate area calculation (for demonstration)
        // In production, use proper geodesic calculations
        const latDiff = bounds.getNorth() - bounds.getSouth();
        const lngDiff = bounds.getEast() - bounds.getWest();
        
        // Convert to meters (approximate)
        const areaM2 = latDiff * lngDiff * 111000 * 111000 * Math.cos(bounds.getCenter().lat * Math.PI / 180);
        const areaHectares = Math.abs(areaM2) / 10000;
        
        return {
            hectares: areaHectares,
            perimeter: this.calculatePerimeter(points)
        };
    }

    calculatePerimeter(points) {
        if (points.length < 2) return 0;
        
        let perimeter = 0;
        for (let i = 0; i < points.length; i++) {
            const current = points[i];
            const next = points[(i + 1) % points.length];
            perimeter += this.haversineDistance(current[0], current[1], next[0], next[1]);
        }
        return perimeter;
    }

    haversineDistance(lat1, lon1, lat2, lon2) {
        const R = 6371000; // Earth radius in meters
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c;
    }

    updateFieldInfo(areaData) {
        document.getElementById('field-area').textContent = 
            `Area: ${areaData.hectares.toFixed(2)} hectares`;
        document.getElementById('field-perimeter').textContent = 
            `Perimeter: ${Math.round(areaData.perimeter)} m`;
    }

    clearCurrentDrawing() {
        // Remove all temporary markers and lines
        this.tempMarkers.forEach(marker => {
            this.map.removeLayer(marker);
        });
        this.tempMarkers = [];

        // Remove current polygon
        if (this.currentPolygon) {
            this.map.removeLayer(this.currentPolygon);
            this.currentPolygon = null;
        }

        // Reset points
        this.polygonPoints = [];

        // Reset field info
        this.updateFieldInfo({ hectares: 0, perimeter: 0 });

        // Disable save button
        document.getElementById('save-field-btn').disabled = true;

        this.showNotification('Drawing cleared', 'info');
    }

    saveCurrentField() {
        if (this.polygonPoints.length < 3) {
            this.showNotification('Please draw a field boundary first', 'error');
            return;
        }

        // Show save modal
        const modal = document.getElementById('field-save-modal');
        if (modal) {
            modal.style.display = 'flex';
            
            // Pre-fill calculated area
            const area = this.calculatePolygonArea(this.polygonPoints);
            document.getElementById('calculated-area').value = 
                `${area.hectares.toFixed(2)} hectares`;
        }
    }

    handleFieldSave() {
        const fieldName = document.getElementById('mapped-field-name').value;
        const cropType = document.getElementById('mapped-crop-type').value;
        
        if (!fieldName || !cropType) {
            this.showNotification('Please fill all required fields', 'error');
            return;
        }

        const area = this.calculatePolygonArea(this.polygonPoints);
        const fieldData = {
            id: Date.now(),
            name: fieldName,
            cropType: cropType,
            coordinates: this.polygonPoints,
            area: area.hectares,
            perimeter: area.perimeter,
            center: this.getPolygonCenter(this.polygonPoints),
            createdAt: new Date().toISOString(),
            userId: this.userId
        };

        // Save to localStorage
        this.savedFields.push(fieldData);
        localStorage.setItem('savedFields', JSON.stringify(this.savedFields));

        // Update fields count
        document.getElementById('fields-count').textContent = this.savedFields.length;

        // Close modal
        document.getElementById('field-save-modal').style.display = 'none';

        // Clear drawing
        this.clearCurrentDrawing();

        // Turn off drawing mode
        this.drawingMode = false;
        document.getElementById('start-drawing').innerHTML = '<i class="fas fa-draw-polygon"></i>';

        this.showNotification(`Field "${fieldName}" saved successfully!`, 'success');

        // Broadcast field to other users
        this.broadcastField(fieldData);
    }

    getPolygonCenter(points) {
        const bounds = L.polygon(points).getBounds();
        return bounds.getCenter();
    }

    loadSavedFields() {
        this.savedFields.forEach(field => {
            this.addFieldToMap(field);
        });
    }

    addFieldToMap(fieldData) {
        const polygon = L.polygon(fieldData.coordinates, {
            color: '#28a745',
            fillColor: '#28a745',
            fillOpacity: 0.3,
            weight: 2
        }).addTo(this.map);

        polygon.bindPopup(`
            <div class="field-popup">
                <h4>${fieldData.name}</h4>
                <p><strong>Crop:</strong> ${fieldData.cropType}</p>
                <p><strong>Area:</strong> ${fieldData.area.toFixed(2)} hectares</p>
                <p><strong>Created:</strong> ${new Date(fieldData.createdAt).toLocaleDateString()}</p>
            </div>
        `);
    }

    // WebSocket functionality for real-time collaboration
    connectWebSocket() {
        // Simulated WebSocket for demo purposes
        // In production, connect to actual WebSocket server
        console.log('Connecting to field mapping WebSocket...');
        
        // Simulate other users joining
        setTimeout(() => {
            this.addOnlineUser('farmer_raj', { lat: 24.7275, lng: 92.7792 });
            this.addOnlineUser('expert_priya', { lat: 24.7268, lng: 92.7785 });
        }, 3000);
    }

    addOnlineUser(userId, location) {
        const marker = L.marker([location.lat, location.lng], {
            icon: L.divIcon({
                className: 'user-marker',
                iconSize: [16, 16],
                html: `<div title="${userId}" style="background: #17a2b8; border: 2px solid white; border-radius: 50%; width: 100%; height: 100%;"></div>`
            })
        }).addTo(this.map);

        this.onlineUsers.set(userId, { marker, location });
        this.updateOnlineUsersList();
    }

    updateOnlineUsersList() {
        const usersList = document.getElementById('online-users-list');
        if (usersList) {
            let usersHTML = '<span class="user-indicator online"><i class="fas fa-circle"></i> You</span>';
            
            this.onlineUsers.forEach((userData, userId) => {
                usersHTML += `<span class="user-indicator online"><i class="fas fa-circle"></i> ${userId}</span>`;
            });
            
            usersList.innerHTML = usersHTML;
        }
    }

    broadcastLocation() {
        if (this.currentLocation) {
            // In production, send via WebSocket
            console.log('Broadcasting location:', this.currentLocation);
        }
    }

    broadcastField(fieldData) {
        // In production, send field data via WebSocket
        console.log('Broadcasting new field:', fieldData);
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        `;

        document.body.appendChild(notification);

        // Auto remove after 5 seconds
        setTimeout(() => {
            notification.remove();
        }, 5000);
    }
}

// Initialize field mapping system when page loads
let fieldMappingSystem = null;

// Original Krishi Mitra functionality
document.addEventListener('DOMContentLoaded', function() {
    initializeTabs();
    initializeChatbot();
    initializeModal();
    initializeImageUpload();
    initializeOfflineStatus();
    initializeInteractivity();
    initializeDefaultContent();
    
    // Initialize field mapping system
    fieldMappingSystem = new FieldMappingSystem();
    
    // Initialize mapping when mapping tab is clicked
    document.querySelector('[data-tab="mapping"]')?.addEventListener('click', () => {
        setTimeout(() => {
            if (!fieldMappingSystem.map) {
                fieldMappingSystem.init();
            } else {
                fieldMappingSystem.map.invalidateSize();
            }
        }, 100);
    });
});

// Tab navigation
function initializeTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tabContents.forEach(tc => tc.classList.remove('active'));

            tab.classList.add('active');
            const tabId = tab.dataset.tab + '-tab';
            const targetTab = document.getElementById(tabId);
            if (targetTab) {
                targetTab.classList.add('active');
            }
        });
    });
}

// Chatbot functionality
function initializeChatbot() {
    const fab = document.getElementById('main-fab');
    const chatbot = document.getElementById('chatbot');
    const chatbotToggle = document.getElementById('chatbot-toggle');
    const sendBtn = document.getElementById('send-btn');
    const chatInput = document.getElementById('chatbot-input');

    fab?.addEventListener('click', () => {
        chatbot.style.display = 'flex';
    });

    chatbotToggle?.addEventListener('click', () => {
        chatbot.style.display = 'none';
    });

    // Send message functionality
    function sendMessage() {
        const message = chatInput.value.trim();
        if (message.length > 0) {
            const messages = document.getElementById('chatbot-messages');
            
            // Add user message
            const userMsg = document.createElement('div');
            userMsg.className = 'user-message';
            userMsg.innerHTML = `<i class="fas fa-user"></i><p>${message}</p>`;
            messages.appendChild(userMsg);

            // Add bot response
            setTimeout(() => {
                const botMsg = document.createElement('div');
                botMsg.className = 'bot-message';
                let response = getSmartResponse(message);
                botMsg.innerHTML = `<i class="fas fa-robot"></i><p>${response}</p>`;
                messages.appendChild(botMsg);
                messages.scrollTop = messages.scrollHeight;
            }, 1000);

            chatInput.value = '';
            messages.scrollTop = messages.scrollHeight;
        }
    }

    // Smart response generator
    function getSmartResponse(message) {
        const lowerMessage = message.toLowerCase();
        
        if (lowerMessage.includes('map') || lowerMessage.includes('field') || lowerMessage.includes('gps')) {
            return "You can use our Field Mapping system to track your exact location and draw field boundaries. Enable GPS and click on the map to start mapping!";
        } else if (lowerMessage.includes('weather') || lowerMessage.includes('rain')) {
            return "Based on current forecast, light rainfall is expected tomorrow. Consider postponing outdoor activities and fertilizer application.";
        } else if (lowerMessage.includes('disease') || lowerMessage.includes('pest')) {
            return "For disease identification, please use our Disease Detection tab to upload crop photos. I can also recommend organic treatment methods.";
        } else if (lowerMessage.includes('fertilizer') || lowerMessage.includes('nutrition')) {
            return "NPK fertilizer is recommended for your current crop stage. Apply during dry weather for best results. Check weather alerts first.";
        } else if (lowerMessage.includes('irrigation') || lowerMessage.includes('water')) {
            return "Monitor soil moisture levels regularly. Current recommendation is to irrigate when moisture drops below 30%. Check your field status.";
        } else {
            return "Thank you for your question! I'm here to help with farming advice, weather updates, crop management, disease detection, and field mapping.";
        }
    }

    sendBtn?.addEventListener('click', sendMessage);
    chatInput?.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            sendMessage();
        }
    });
}

// Modal functionality for adding fields
function initializeModal() {
    const addFieldBtn = document.getElementById('add-field-btn');
    const addFieldModal = document.getElementById('add-field-modal');
    const closeModal = document.getElementById('close-modal');
    const cancelBtn = document.getElementById('cancel-btn');
    const fieldForm = document.getElementById('field-form');

    addFieldBtn?.addEventListener('click', () => {
        addFieldModal.style.display = 'flex';
    });

    closeModal?.addEventListener('click', () => {
        addFieldModal.style.display = 'none';
    });

    cancelBtn?.addEventListener('click', () => {
        addFieldModal.style.display = 'none';
    });

    // Field form submission
    fieldForm?.addEventListener('submit', function(e) {
        e.preventDefault();
        
        const fieldName = document.getElementById('field-name').value;
        const cropType = document.getElementById('crop-type').value;
        const fieldArea = document.getElementById('field-area').value;
        const soilType = document.getElementById('soil-type').value;

        const fieldsList = document.getElementById('fields-list');
        const newField = document.createElement('div');
        newField.className = 'field-card';

        // Generate random yield prediction
        const yieldPredictions = {
            rice: (Math.random() * 2 + 3).toFixed(1),
            wheat: (Math.random() * 1.5 + 2.5).toFixed(1),
            corn: (Math.random() * 3 + 4).toFixed(1),
            cotton: (Math.random() * 1 + 1.5).toFixed(1),
            sugarcane: (Math.random() * 20 + 40).toFixed(1),
            tomato: (Math.random() * 15 + 25).toFixed(1),
            potato: (Math.random() * 10 + 15).toFixed(1),
            onion: (Math.random() * 8 + 12).toFixed(1)
        };

        const cropIcons = {
            rice: 'fas fa-seedling',
            wheat: 'fas fa-wheat-awn',
            corn: 'fas fa-corn',
            cotton: 'fas fa-cloud',
            sugarcane: 'fas fa-leaf',
            tomato: 'fas fa-apple-alt',
            potato: 'fas fa-circle',
            onion: 'fas fa-circle'
        };

        newField.innerHTML = `
            <div class="field-image">
                <i class="${cropIcons[cropType] || 'fas fa-seedling'} field-icon"></i>
            </div>
            <div class="field-info">
                <h3>${fieldName}</h3>
                <div class="field-metrics">
                    <div class="metric">
                        <strong>Crop:</strong> ${cropType.charAt(0).toUpperCase() + cropType.slice(1)}
                    </div>
                    <div class="metric">
                        <strong>Area:</strong> ${fieldArea} acres
                    </div>
                    <div class="metric">
                        <strong>Stage:</strong> Planning
                    </div>
                </div>
                <div class="field-metrics">
                    <div class="metric health-good">
                        <strong>Health:</strong> Good
                    </div>
                    <div class="metric">
                        <strong>Yield:</strong> ${yieldPredictions[cropType] || '3.5'} tons/acre
                    </div>
                </div>
            </div>
            <div class="field-actions">
                <button class="btn-primary">View Details</button>
                <button class="btn-secondary">Edit</button>
            </div>
        `;

        fieldsList.appendChild(newField);
        addFieldModal.style.display = 'none';
        fieldForm.reset();

        // Update fields count
        const currentCount = parseInt(document.getElementById('fields-count').textContent);
        document.getElementById('fields-count').textContent = currentCount + 1;

        // Show notification
        const notification = document.createElement('div');
        notification.className = 'notification success';
        notification.innerHTML = `<i class="fas fa-check-circle"></i><span>Field "${fieldName}" added successfully!</span>`;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.remove();
        }, 3000);
    });
}

// Image upload functionality
function initializeImageUpload() {
    const cameraBtn = document.getElementById('camera-btn');
    const uploadBtn = document.getElementById('upload-btn');
    const fileInput = document.getElementById('file-input');
    const previewSection = document.getElementById('preview-section');
    const previewImg = document.getElementById('preview-img');
    const analysisResult = document.getElementById('analysis-result');

    uploadBtn?.addEventListener('click', () => {
        fileInput.click();
    });

    cameraBtn?.addEventListener('click', () => {
        // For mobile devices, this will open camera
        fileInput.setAttribute('capture', 'camera');
        fileInput.click();
    });

    fileInput?.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                previewImg.src = e.target.result;
                previewSection.style.display = 'block';
                
                // Simulate AI analysis
                analysisResult.innerHTML = '<h4>AI is processing your crop image. Please wait...</h4><div class="loading-bar"><div class="loading-progress"></div></div>';
                
                setTimeout(() => {
                    const diseases = [
                        { disease: 'Leaf Blight', confidence: '92%', action: 'Apply copper fungicide immediately' },
                        { disease: 'Powdery Mildew', confidence: '87%', action: 'Increase air circulation, apply sulfur spray' },
                        { disease: 'Bacterial Spot', confidence: '78%', action: 'Remove affected leaves, apply bactericide' },
                        { disease: 'Healthy Plant', confidence: '95%', action: 'Continue regular monitoring' }
                    ];
                    
                    const randomResult = diseases[Math.floor(Math.random() * diseases.length)];
                    const isHealthy = randomResult.disease === 'Healthy Plant';
                    
                    analysisResult.innerHTML = `
                        <h4>Analysis Complete</h4>
                        <div style="color: ${isHealthy ? '#28a745' : '#dc3545'};">
                            <p><strong>Detection:</strong> ${randomResult.disease}</p>
                            <p><strong>Confidence:</strong> ${randomResult.confidence}</p>
                            <p><strong>Recommendation:</strong> ${randomResult.action}</p>
                        </div>
                    `;
                }, 3000);
            };
            reader.readAsDataURL(file);
        }
    });
}

// Offline status
function initializeOfflineStatus() {
    const offlineIndicator = document.getElementById('offline-indicator');
    
    function updateOnlineStatus() {
        if (navigator.onLine) {
            offlineIndicator.style.display = 'none';
        } else {
            offlineIndicator.style.display = 'flex';
        }
    }

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    updateOnlineStatus();
}

// Interactive features
function initializeInteractivity() {
    // Task completion
    document.addEventListener('click', function(e) {
        if (e.target.textContent === 'Complete') {
            const taskCard = e.target.closest('.task-card');
            if (taskCard) {
                taskCard.style.opacity = '0.5';
                e.target.textContent = 'Completed';
                e.target.disabled = true;
            }
        }
        
        // Post interactions
        if (e.target.classList.contains('like-btn')) {
            e.target.classList.toggle('active');
            const icon = e.target.querySelector('i');
            icon.className = e.target.classList.contains('active') ? 
                'fas fa-heart' : 'far fa-heart';
        }
    });
}

// Default content
function initializeDefaultContent() {
    // Initialize default fields
    const fieldsList = document.getElementById('fields-list');
    if (fieldsList && fieldsList.children.length === 0) {
        const defaultFields = [
            {
                name: "North Field",
                crop: "Rice (Basmati)",
                area: "2.5 acres",
                stage: "Flowering",
                health: "good",
                yield: "4.2"
            },
            {
                name: "South Field", 
                crop: "Wheat (HD-2967)",
                area: "1.8 acres",
                stage: "Grain Filling",
                health: "average",
                yield: "3.8"
            }
        ];

        defaultFields.forEach(field => {
            const fieldCard = document.createElement('div');
            fieldCard.className = 'field-card';
            fieldCard.innerHTML = `
                <div class="field-image">
                    <i class="fas fa-seedling field-icon"></i>
                </div>
                <div class="field-info">
                    <h3>${field.name}</h3>
                    <div class="field-metrics">
                        <div class="metric">
                            <strong>Crop:</strong> ${field.crop}
                        </div>
                        <div class="metric">
                            <strong>Area:</strong> ${field.area}
                        </div>
                        <div class="metric">
                            <strong>Stage:</strong> ${field.stage}
                        </div>
                    </div>
                    <div class="field-metrics">
                        <div class="metric health-${field.health}">
                            <strong>Health:</strong> ${field.health === 'good' ? 'Good' : 'Average'}
                        </div>
                        <div class="metric">
                            <strong>Yield:</strong> ${field.yield} tons/acre
                        </div>
                    </div>
                </div>
                <div class="field-actions">
                    <button class="btn-primary">View Details</button>
                    <button class="btn-secondary">Edit</button>
                </div>
            `;
            fieldsList.appendChild(fieldCard);
        });
    }

    // Initialize community posts
    const communityPosts = document.getElementById('community-posts');
    if (communityPosts && communityPosts.children.length === 0) {
        const posts = [
            {
                author: "Rajesh Kumar",
                time: "2 hours ago",
                content: "Great harvest this season! My wheat yield increased by 15% using the recommended fertilizer schedule from Krishi Mitra.",
                likes: 24
            },
            {
                author: "Priya Sharma", 
                time: "5 hours ago",
                content: "Weather alert: Heavy rainfall expected tomorrow. Make sure to cover your crops and check drainage systems.",
                likes: 18
            },
            {
                author: "Agricultural Expert",
                time: "1 day ago", 
                content: "Tip of the day: Monitor soil moisture levels regularly during flowering stage. Optimal moisture ensures better grain formation.",
                likes: 42
            }
        ];

        posts.forEach(post => {
            const postCard = document.createElement('div');
            postCard.className = 'post-card';
            postCard.innerHTML = `
                <div class="post-header">
                    <div class="user-avatar">
                        <i class="fas fa-user-circle"></i>
                    </div>
                    <div class="user-info">
                        <h4>${post.author}</h4>
                        <span class="post-time">${post.time}</span>
                    </div>
                </div>
                <div class="post-content">
                    <p>${post.content}</p>
                </div>
                <div class="post-actions">
                    <button class="like-btn">
                        <i class="far fa-heart"></i> ${post.likes}
                    </button>
                    <button class="comment-btn">
                        <i class="far fa-comment"></i> Comment
                    </button>
                    <button class="share-btn">
                        <i class="far fa-share"></i> Share
                    </button>
                </div>
            `;
            communityPosts.appendChild(postCard);
        });
    }
}

