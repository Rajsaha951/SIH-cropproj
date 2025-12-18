// Global variables
let currentPredictionData = null;

// API Base URL - Update this when deploying
const API_BASE_URL = 'http://localhost:3000/api';

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
    loadCurrentWeather();
    setupEventListeners();
    loadSavedFormData();
});


function initializeApp() {
    console.log('AI Crop Yield Predictor initialized');
    
    // Check if geolocation is available
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            updateLocationWeather,
            handleLocationError,
            { timeout: 5000 }
        );
    }
}

// Setup event listeners
function setupEventListeners() {
    // Form auto-save
    document.querySelectorAll('input, select').forEach(element => {
        element.addEventListener('change', saveFormData);
        element.addEventListener('blur', saveFormData);
    });
    
    // Keyboard shortcuts
    document.addEventListener('keydown', function(e) {
        if (e.ctrlKey && e.key === 'Enter') {
            predictYield();
        }
    });
    
    // Form validation on input
    document.querySelectorAll('input[type="number"]').forEach(input => {
        input.addEventListener('input', validateNumericInput);
    });
}

// Load current weather data
function loadCurrentWeather() {
    // Simulated weather data - replace with real weather API
    const weatherData = {
        temperature: 28,
        humidity: 75,
        rainfall: 12,
        description: 'Partly Cloudy',
        location: 'Bhubaneswar'
    };
    
    updateWeatherDisplay(weatherData);
    autoFillWeatherData(weatherData);
}

// Update weather display
function updateWeatherDisplay(data) {
    document.getElementById('currentTemp').textContent = `${data.temperature}°C`;
    document.getElementById('currentHumidity').textContent = `${data.humidity}%`;
    document.getElementById('currentRainfall').textContent = `${data.rainfall}mm`;
    document.getElementById('weatherDesc').textContent = data.description;
    document.getElementById('currentLocation').textContent = data.location;
}

// Auto-fill weather data in form
function autoFillWeatherData(data) {
    if (!document.getElementById('temperature').value) {
        document.getElementById('temperature').value = data.temperature;
    }
    if (!document.getElementById('humidity').value) {
        document.getElementById('humidity').value = data.humidity;
    }
    if (!document.getElementById('rainfall').value) {
        document.getElementById('rainfall').value = 250; // Monthly average
    }
}

// Main prediction function
async function predictYield() {
    // Validate form data
    if (!validateFormData()) {
        return;
    }
    
    // Show loading state
    showLoadingState();
    
    // Collect form data
    const formData = collectFormData();
    
    try {
        // Make API call to backend
        const response = await fetch(`${API_BASE_URL}/predict`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(formData)
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const result = await response.json();
        
        // Store prediction data
        currentPredictionData = result;
        
        // Display results
        displayPredictionResults(result);
        
        // Show success notification
        showNotification('Prediction generated successfully!', 'success');
        
        // Scroll to results on mobile
        if (window.innerWidth <= 768) {
            document.querySelector('.results-panel').scrollIntoView({behavior: 'smooth'});
        }
        
    } catch (error) {
        console.error('Prediction error:', error);
        
        // Fallback to client-side calculation
        const fallbackResult = generateFallbackPrediction(formData);
        displayPredictionResults(fallbackResult);
        
        showNotification('Using offline prediction model', 'warning');
    }
}

// Collect form data
function collectFormData() {
    return {
        basic_info: {
            crop_type: document.getElementById('cropType').value,
            district: document.getElementById('district').value,
            farm_size: parseFloat(document.getElementById('farmSize').value) || 2,
            season: document.getElementById('season').value
        },
        weather_data: {
            rainfall: parseFloat(document.getElementById('rainfall').value) || 200,
            temperature: parseFloat(document.getElementById('temperature').value) || 28,
            humidity: parseFloat(document.getElementById('humidity').value) || 75,
            sunshine: parseFloat(document.getElementById('sunshine').value) || 8
        },
        soil_data: {
            ph: parseFloat(document.getElementById('soilPH').value) || 6.5,
            nitrogen: parseFloat(document.getElementById('nitrogen').value) || 40,
            phosphorus: parseFloat(document.getElementById('phosphorus').value) || 25,
            potassium: parseFloat(document.getElementById('potassium').value) || 35,
            organic_matter: parseFloat(document.getElementById('organicMatter').value) || 2.5,
            soil_type: document.getElementById('soilType').value
        }
    };
}

// Validate form data
function validateFormData() {
    const requiredFields = [
        { id: 'cropType', name: 'Crop Type' },
        { id: 'district', name: 'District' },
        { id: 'farmSize', name: 'Farm Size' }
    ];
    
    for (const field of requiredFields) {
        const element = document.getElementById(field.id);
        if (!element.value || element.value.trim() === '') {
            showNotification(`Please fill in ${field.name}`, 'error');
            element.focus();
            return false;
        }
    }
    
    // Validate numeric ranges
    const numericValidations = [
        { id: 'farmSize', min: 0.1, max: 1000, name: 'Farm Size' },
        { id: 'rainfall', min: 0, max: 3000, name: 'Rainfall' },
        { id: 'temperature', min: 0, max: 50, name: 'Temperature' },
        { id: 'humidity', min: 0, max: 100, name: 'Humidity' },
        { id: 'soilPH', min: 3, max: 10, name: 'Soil pH' }
    ];
    
    for (const validation of numericValidations) {
        const element = document.getElementById(validation.id);
        const value = parseFloat(element.value);
        
        if (element.value && (isNaN(value) || value < validation.min || value > validation.max)) {
            showNotification(`${validation.name} must be between ${validation.min} and ${validation.max}`, 'error');
            element.focus();
            return false;
        }
    }
    
    return true;
}

// Validate numeric input in real-time
function validateNumericInput(event) {
    const input = event.target;
    const value = input.value;
    
    // Remove non-numeric characters except decimal point
    input.value = value.replace(/[^0-9.]/g, '');
    
    // Ensure only one decimal point
    const parts = input.value.split('.');
    if (parts.length > 2) {
        input.value = parts[0] + '.' + parts.slice(1).join('');
    }
}

// Show loading state
function showLoadingState() {
    document.getElementById('defaultMessage').style.display = 'none';
    document.getElementById('predictionResults').style.display = 'none';
    document.getElementById('loadingMessage').style.display = 'block';
}

// Display prediction results
function displayPredictionResults(data) {
    // Hide loading, show results
    document.getElementById('loadingMessage').style.display = 'none';
    document.getElementById('predictionResults').style.display = 'block';
    
    // Update main prediction values
    document.getElementById('yieldValue').textContent = `${data.predicted_yield} tons/hectare`;
    document.getElementById('confidenceBadge').textContent = `${data.confidence}% Confidence`;
    
    // Update analysis cards
    document.getElementById('totalYield').textContent = data.total_yield.toFixed(1);
    document.getElementById('revenue').textContent = `₹${data.expected_revenue.toLocaleString()}`;
    document.getElementById('improvement').textContent = data.improvement_potential;
    document.getElementById('riskLevel').textContent = data.risk_assessment;
    
    // Display recommendations
    displayRecommendations(data.recommendations);
}

// Display recommendations
function displayRecommendations(recommendations) {
    const container = document.getElementById('recommendationsList');
    container.innerHTML = '';
    
    recommendations.forEach(rec => {
        const recElement = document.createElement('div');
        recElement.className = 'recommendation-item';
        recElement.innerHTML = `
            <div class="recommendation-icon">
                <i class="${rec.icon}"></i>
            </div>
            <div>
                <strong>${rec.title}:</strong> ${rec.description}
            </div>
        `;
        container.appendChild(recElement);
    });
}

// Generate fallback prediction (client-side calculation)
function generateFallbackPrediction(data) {
    let baseYield = 3.5;
    let confidence = 75;
    
    // Advanced yield calculation logic
    if (data.soil_data.ph >= 6.0 && data.soil_data.ph <= 7.0) {
        baseYield += 0.4;
        confidence += 5;
    }
    
    if (data.weather_data.rainfall > 200 && data.weather_data.rainfall < 400) {
        baseYield += 0.5;
        confidence += 8;
    }
    
    if (data.soil_data.nitrogen > 40) {
        baseYield += 0.3;
        confidence += 4;
    }
    
    if (data.soil_data.organic_matter > 2.0) {
        baseYield += 0.2;
        confidence += 3;
    }
    
    // Crop-specific adjustments
    const cropMultipliers = {
        'rice': 1.1,
        'wheat': 0.9,
        'pulses': 0.7,
        'maize': 1.0,
        'sugarcane': 2.5
    };
    
    baseYield *= cropMultipliers[data.basic_info.crop_type.toLowerCase()] || 1.0;
    
    // Season adjustments
    if (data.basic_info.season === 'Kharif (Monsoon)') {
        baseYield *= 1.05;
    }
    
    // Cap confidence at 95%
    confidence = Math.min(confidence, 95);
    
    const totalYield = baseYield * data.basic_info.farm_size;
    const revenue = Math.round(totalYield * 15000);
    const improvement = Math.round((baseYield - 3.5) / 3.5 * 100);
    
    return {
        predicted_yield: baseYield.toFixed(1),
        confidence: confidence,
        total_yield: totalYield,
        expected_revenue: revenue,
        improvement_potential: improvement > 0 ? `+${improvement}%` : `${improvement}%`,
        risk_assessment: confidence > 85 ? 'Low' : confidence > 70 ? 'Medium' : 'High',
        recommendations: generateSmartRecommendations(data)
    };
}

// Generate smart recommendations
function generateSmartRecommendations(data) {
    const recommendations = [];
    
    if (data.soil_data.nitrogen < 40) {
        recommendations.push({
            icon: 'fas fa-flask',
            title: 'Nitrogen Boost',
            description: 'Apply Urea fertilizer at 150 kg/ha in 3 split doses'
        });
    }
    
    if (data.weather_data.rainfall < 200) {
        recommendations.push({
            icon: 'fas fa-tint',
            title: 'Irrigation Management',
            description: 'Install drip irrigation system for 30% water savings'
        });
    }
    
    if (data.soil_data.ph < 6.0) {
        recommendations.push({
            icon: 'fas fa-balance-scale',
            title: 'Soil pH Correction',
            description: 'Apply agricultural lime at 2-3 tons/hectare before planting'
        });
    }
    
    if (data.weather_data.humidity > 80) {
        recommendations.push({
            icon: 'fas fa-bug',
            title: 'Disease Prevention',
            description: 'High humidity increases fungal risk - apply preventive fungicide'
        });
    }
    
    recommendations.push({
        icon: 'fas fa-calendar-alt',
        title: 'Optimal Timing',
        description: `Best planting window: ${getOptimalPlantingTime(data.basic_info.season, data.basic_info.crop_type)}`
    });
    
    return recommendations;
}

// Get optimal planting time
function getOptimalPlantingTime(season, crop) {
    const timings = {
        'Kharif (Monsoon)': {
            'Rice': 'Mid June to July',
            'Wheat': 'Not suitable',
            'Pulses': 'June to August',
            'Maize': 'June to July',
            'Sugarcane': 'April to June'
        },
        'Rabi (Winter)': {
            'Rice': 'Not common',
            'Wheat': 'November to December',
            'Pulses': 'October to November',
            'Maize': 'November to December',
            'Sugarcane': 'October to November'
        },
        'Zaid (Summer)': {
            'Rice': 'March to April',
            'Wheat': 'Not suitable',
            'Pulses': 'March to April',
            'Maize': 'March to April',
            'Sugarcane': 'February to March'
        }
    };
    
    return timings[season]?.[crop] || 'Consult local agricultural officer';
}

// Save form data to localStorage
function saveFormData() {
    const formData = {};
    document.querySelectorAll('input, select').forEach(input => {
        if (input.id) {
            formData[input.id] = input.value;
        }
    });
    localStorage.setItem('cropPredictorFormData', JSON.stringify(formData));
}

// Load saved form data
function loadSavedFormData() {
    const savedData = localStorage.getItem('cropPredictorFormData');
    if (savedData) {
        try {
            const data = JSON.parse(savedData);
            Object.keys(data).forEach(key => {
                const element = document.getElementById(key);
                if (element && data[key]) {
                    element.value = data[key];
                }
            });
        } catch (error) {
            console.warn('Error loading saved form data:', error);
        }
    }
}

// Show notification
function showNotification(message, type = 'success') {
    const container = document.getElementById('notificationContainer');
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icon = type === 'error' ? 'fas fa-exclamation-circle' : 
                type === 'warning' ? 'fas fa-exclamation-triangle' : 
                'fas fa-check-circle';
    
    notification.innerHTML = `
        <i class="${icon}"></i>
        <span>${message}</span>
    `;
    
    container.appendChild(notification);
    
    // Auto remove after 4 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
        }
    }, 4000);
}

// Language change function
function changeLanguage() {
    const lang = document.getElementById('language').value;
    
    // Language mapping for basic text
    const translations = {
        'hi': {
            'title': '🌾 एआई फसल उत्पादन पूर्वानुमान',
            'subtitle': 'ओडिशा सरकार - स्मार्ट खेती पहल'
        },
        'od': {
            'title': '🌾 ଏଆଇ ଫସଲ ଉତ୍ପାଦନ ପୂର୍ବାନୁମାନ',
            'subtitle': 'ଓଡିଶା ସରକାର - ସ୍ମାର୍ଟ କୃଷି ପଦକ୍ଷେପ'
        }
    };
    
    if (translations[lang]) {
        document.querySelector('.header h1').textContent = translations[lang].title;
        document.querySelector('.header p').textContent = translations[lang].subtitle;
    } else {
        // Reset to English
        document.querySelector('.header h1').innerHTML = '<i class="fas fa-seedling"></i> AI Crop Yield Predictor';
        document.querySelector('.header p').textContent = 'Government of Odisha - Smart Farming Initiative';
    }
    
    showNotification(`Language changed to ${lang === 'hi' ? 'Hindi' : lang === 'od' ? 'Odia' : 'English'}`);
}

// Handle geolocation success
function updateLocationWeather(position) {
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    
    // In a real implementation, use these coordinates to fetch weather data
    console.log(`Location: ${lat}, ${lon}`);
    
    // Update location display
    document.getElementById('currentLocation').textContent = 'Current Location';
}

// Handle geolocation error
function handleLocationError(error) {
    console.warn('Geolocation error:', error);
    // Continue with default location
}

// Export functions for testing (if needed)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        collectFormData,
        validateFormData,
        generateFallbackPrediction,
        generateSmartRecommendations
    };
}
