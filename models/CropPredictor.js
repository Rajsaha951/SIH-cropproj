class CropPredictor {
    constructor() {
        this.modelVersion = '1.0.0';
        this.cropModels = new Map();
        this.initializeModels();
    }

    initializeModels() {
        // Initialize crop-specific models
        // In production, load actual ML models here
        console.log('Initializing AI crop prediction models...');
    }

    async predict(inputData) {
        const { basic_info, weather_data, soil_data } = inputData;
        
        // Extract features
        const features = this.extractFeatures(inputData);
        
        // Get base yield for crop
        let predictedYield = this.getBaseYield(basic_info.crop_type);
        let confidence = 75;

        // Apply weather factors
        const weatherFactor = this.calculateWeatherFactor(weather_data);
        predictedYield *= weatherFactor.multiplier;
        confidence += weatherFactor.confidenceBoost;

        // Apply soil factors
        const soilFactor = this.calculateSoilFactor(soil_data);
        predictedYield *= soilFactor.multiplier;
        confidence += soilFactor.confidenceBoost;

        // Apply season factors
        const seasonFactor = this.getSeasonFactor(basic_info.season, basic_info.crop_type);
        predictedYield *= seasonFactor;

        // Apply regional factors
        const regionalFactor = this.getRegionalFactor(basic_info.district, basic_info.crop_type);
        predictedYield *= regionalFactor;

        // Normalize confidence
        confidence = Math.min(Math.max(confidence, 60), 95);

        return {
            predicted_yield: predictedYield,
            confidence: confidence,
            features_used: features,
            model_factors: {
                weather: weatherFactor,
                soil: soilFactor,
                season: seasonFactor,
                regional: regionalFactor
            }
        };
    }

    extractFeatures(inputData) {
        return {
            crop_type: inputData.basic_info.crop_type,
            district: inputData.basic_info.district,
            season: inputData.basic_info.season,
            rainfall: inputData.weather_data.rainfall,
            temperature: inputData.weather_data.temperature,
            humidity: inputData.weather_data.humidity,
            soil_ph: inputData.soil_data.ph,
            nitrogen: inputData.soil_data.nitrogen,
            phosphorus: inputData.soil_data.phosphorus,
            potassium: inputData.soil_data.potassium,
            organic_matter: inputData.soil_data.organic_matter,
            soil_type: inputData.soil_data.soil_type
        };
    }

    getBaseYield(cropType) {
        const baseYields = {
            'Rice': 4.2,
            'Wheat': 3.8,
            'Pulses': 2.5,
            'Maize': 4.0,
            'Sugarcane': 12.0
        };
        return baseYields[cropType] || 3.5;
    }

    calculateWeatherFactor(weatherData) {
        let multiplier = 1.0;
        let confidenceBoost = 0;

        // Rainfall factor
        if (weatherData.rainfall >= 200 && weatherData.rainfall <= 800) {
            multiplier += 0.15;
            confidenceBoost += 8;
        } else if (weatherData.rainfall < 150) {
            multiplier -= 0.2;
            confidenceBoost -= 5;
        } else if (weatherData.rainfall > 1000) {
            multiplier -= 0.1;
            confidenceBoost -= 3;
        }

        // Temperature factor
        if (weatherData.temperature >= 22 && weatherData.temperature <= 30) {
            multiplier += 0.1;
            confidenceBoost += 5;
        } else if (weatherData.temperature < 18 || weatherData.temperature > 35) {
            multiplier -= 0.15;
            confidenceBoost -= 8;
        }

        // Humidity factor
        if (weatherData.humidity >= 60 && weatherData.humidity <= 80) {
            multiplier += 0.05;
            confidenceBoost += 3;
        } else if (weatherData.humidity < 40 || weatherData.humidity > 90) {
            multiplier -= 0.08;
            confidenceBoost -= 5;
        }

        return { multiplier, confidenceBoost };
    }

    calculateSoilFactor(soilData) {
        let multiplier = 1.0;
        let confidenceBoost = 0;

        // pH factor
        if (soilData.ph >= 6.0 && soilData.ph <= 7.5) {
            multiplier += 0.12;
            confidenceBoost += 6;
        } else if (soilData.ph < 5.5 || soilData.ph > 8.5) {
            multiplier -= 0.15;
            confidenceBoost -= 8;
        }

        // Nitrogen factor
        if (soilData.nitrogen >= 40) {
            multiplier += 0.08;
            confidenceBoost += 4;
        } else if (soilData.nitrogen < 25) {
            multiplier -= 0.12;
            confidenceBoost -= 6;
        }

        // Organic matter factor
        if (soilData.organic_matter >= 2.5) {
            multiplier += 0.06;
            confidenceBoost += 3;
        } else if (soilData.organic_matter < 1.5) {
            multiplier -= 0.08;
            confidenceBoost -= 4;
        }

        // Soil type factor
        const soilTypeFactors = {
            'Loamy': 1.05,
            'Clay': 0.98,
            'Sandy': 0.92,
            'Silty': 1.02
        };
        multiplier *= soilTypeFactors[soilData.soil_type] || 1.0;

        return { multiplier, confidenceBoost };
    }

    getSeasonFactor(season, cropType) {
        const seasonFactors = {
            'Kharif (Monsoon)': {
                'Rice': 1.1,
                'Pulses': 1.05,
                'Maize': 1.08,
                'Sugarcane': 1.0,
                'Wheat': 0.7
            },
            'Rabi (Winter)': {
                'Wheat': 1.15,
                'Pulses': 1.1,
                'Maize': 1.02,
                'Rice': 0.8,
                'Sugarcane': 0.95
            },
            'Zaid (Summer)': {
                'Rice': 0.9,
                'Maize': 0.95,
                'Pulses': 0.85,
                'Sugarcane': 1.05,
                'Wheat': 0.6
            }
        };

        return seasonFactors[season]?.[cropType] || 1.0;
    }

    getRegionalFactor(district, cropType) {
        // District-specific factors for Odisha
        const regionalFactors = {
            'Cuttack': {
                'Rice': 1.08,
                'Wheat': 0.95,
                'Pulses': 1.02
            },
            'Puri': {
                'Rice': 1.12,
                'Wheat': 0.88,
                'Pulses': 1.0
            },
            'Sambalpur': {
                'Rice': 1.05,
                'Wheat': 1.1,
                'Pulses': 1.08
            },
            'Bhubaneswar': {
                'Rice': 1.06,
                'Wheat': 1.0,
                'Pulses': 1.04
            },
            'Berhampur': {
                'Rice': 1.04,
                'Wheat': 0.92,
                'Pulses': 1.06
            }
        };

        return regionalFactors[district]?.[cropType] || 1.0;
    }

    getModelVersion() {
        return this.modelVersion;
    }
}

module.exports = CropPredictor;
