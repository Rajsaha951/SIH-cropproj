const express = require('express');
const Joi = require('joi');
const router = express.Router();

// Import ML models and utilities
const CropPredictor = require('../models/CropPredictor');
const WeatherService = require('../services/WeatherService');
const RecommendationEngine = require('../services/RecommendationEngine');

// Validation schema
const predictionSchema = Joi.object({
    basic_info: Joi.object({
        crop_type: Joi.string().valid('Rice', 'Wheat', 'Pulses', 'Maize', 'Sugarcane').required(),
        district: Joi.string().required(),
        farm_size: Joi.number().min(0.1).max(1000).required(),
        season: Joi.string().valid('Kharif (Monsoon)', 'Rabi (Winter)', 'Zaid (Summer)').required()
    }).required(),
    weather_data: Joi.object({
        rainfall: Joi.number().min(0).max(3000).required(),
        temperature: Joi.number().min(0).max(50).required(),
        humidity: Joi.number().min(0).max(100).required(),
        sunshine: Joi.number().min(0).max(24).default(8)
    }).required(),
    soil_data: Joi.object({
        ph: Joi.number().min(3).max(10).required(),
        nitrogen: Joi.number().min(0).max(200).required(),
        phosphorus: Joi.number().min(0).max(100).required(),
        potassium: Joi.number().min(0).max(200).required(),
        organic_matter: Joi.number().min(0).max(10).default(2.5),
        soil_type: Joi.string().valid('Clay', 'Loamy', 'Sandy', 'Silty').required()
    }).required()
});

// POST /api/predict - Main prediction endpoint
router.post('/', async (req, res) => {
    try {
        // Validate input data
        const { error, value } = predictionSchema.validate(req.body);
        if (error) {
            return res.status(400).json({
                error: 'Invalid input data',
                details: error.details.map(d => d.message)
            });
        }

        const inputData = value;
        
        // Initialize ML model
        const predictor = new CropPredictor();
        
        // Get enhanced weather data if needed
        try {
            const enhancedWeather = await WeatherService.getEnhancedWeatherData(
                inputData.basic_info.district,
                inputData.weather_data
            );
            inputData.weather_data = { ...inputData.weather_data, ...enhancedWeather };
        } catch (weatherError) {
            console.warn('Weather service unavailable, using provided data');
        }

        // Make prediction
        const prediction = await predictor.predict(inputData);
        
        // Generate recommendations
        const recommendations = RecommendationEngine.generateRecommendations(
            inputData,
            prediction
        );

        // Calculate additional metrics
        const totalYield = prediction.predicted_yield * inputData.basic_info.farm_size;
        const expectedRevenue = Math.round(totalYield * getCropPrice(inputData.basic_info.crop_type));
        const improvementPotential = calculateImprovementPotential(inputData, prediction);
        const riskAssessment = assessRisk(inputData, prediction);

        const response = {
            predicted_yield: prediction.predicted_yield.toFixed(1),
            confidence: Math.round(prediction.confidence),
            total_yield: totalYield,
            expected_revenue: expectedRevenue,
            improvement_potential: improvementPotential,
            risk_assessment: riskAssessment,
            recommendations: recommendations,
            metadata: {
                model_version: predictor.getModelVersion(),
                prediction_date: new Date().toISOString(),
                district: inputData.basic_info.district,
                crop_type: inputData.basic_info.crop_type
            }
        };

        // Log prediction for analytics
        logPrediction(inputData, response);

        res.json(response);

    } catch (error) {
        console.error('Prediction error:', error);
        res.status(500).json({
            error: 'Prediction service temporarily unavailable',
            message: 'Please try again later or use offline mode'
        });
    }
});

// GET /api/predict/history - Get prediction history
router.get('/history', async (req, res) => {
    try {
        // In a real implementation, fetch from database
        const history = await getPredictionHistory(req.query);
        res.json(history);
    } catch (error) {
        console.error('History fetch error:', error);
        res.status(500).json({ error: 'Unable to fetch prediction history' });
    }
});

// Helper functions
function getCropPrice(cropType) {
    const prices = {
        'Rice': 15000,      // per ton
        'Wheat': 18000,
        'Pulses': 45000,
        'Maize': 12000,
        'Sugarcane': 3000
    };
    return prices[cropType] || 15000;
}

function calculateImprovementPotential(inputData, prediction) {
    const baseYield = getBaseYield(inputData.basic_info.crop_type);
    const improvement = ((prediction.predicted_yield - baseYield) / baseYield) * 100;
    return improvement > 0 ? `+${Math.round(improvement)}%` : `${Math.round(improvement)}%`;
}

function getBaseYield(cropType) {
    const baseYields = {
        'Rice': 3.5,
        'Wheat': 3.0,
        'Pulses': 2.0,
        'Maize': 3.2,
        'Sugarcane': 8.0
    };
    return baseYields[cropType] || 3.0;
}

function assessRisk(inputData, prediction) {
    const confidence = prediction.confidence;
    const weatherRisk = assessWeatherRisk(inputData.weather_data);
    const soilRisk = assessSoilRisk(inputData.soil_data);
    
    const overallRisk = (confidence + weatherRisk + soilRisk) / 3;
    
    if (overallRisk > 80) return 'Low';
    if (overallRisk > 60) return 'Medium';
    return 'High';
}

function assessWeatherRisk(weatherData) {
    let score = 80;
    
    if (weatherData.rainfall < 100 || weatherData.rainfall > 1000) score -= 20;
    if (weatherData.temperature < 15 || weatherData.temperature > 35) score -= 15;
    if (weatherData.humidity < 40 || weatherData.humidity > 85) score -= 10;
    
    return Math.max(0, score);
}

function assessSoilRisk(soilData) {
    let score = 80;
    
    if (soilData.ph < 6.0 || soilData.ph > 8.0) score -= 15;
    if (soilData.nitrogen < 30) score -= 20;
    if (soilData.organic_matter < 1.5) score -= 15;
    
    return Math.max(0, score);
}

function logPrediction(inputData, response) {
    // In a real implementation, log to database or analytics service
    console.log(`Prediction logged: ${inputData.basic_info.crop_type} in ${inputData.basic_info.district} - ${response.predicted_yield} tons/ha`);
}

async function getPredictionHistory(query) {
    // Mock implementation - replace with actual database query
    return {
        predictions: [],
        total: 0,
        page: 1,
        limit: 10
    };
}

module.exports = router;
