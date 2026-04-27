const mongoose = require('mongoose');

const normalizeDestinationName = (value) => {
  if (!value) return '';

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(thanh pho|tp|city)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
};

const destinationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  normalizedName: {
    type: String,
    trim: true,
    index: true
  },
  specialties: {
    type: String,
    default: 'Dang cap nhat'
  },
  famousSpots: [{
    name: { type: String },
    description: { type: String },
    image: { type: String }
  }],
  description: {
    type: String,
    required: true
  },
  country: {
    type: String,
    required: true
  },
  city: {
    type: String,
    required: true
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      required: true
    }
  },
  category: {
    type: String,
    enum: ['city', 'beach', 'mountain', 'cultural', 'adventure', 'nature', 'historical'],
    required: true
  },
  budgetRange: {
    min: { type: Number, required: true },
    max: { type: Number, required: true }
  },
  recommendedDuration: {
    type: Number,
    default: 3
  },
  bestTimeToVisit: [String],
  climate: {
    type: String,
    enum: ['tropical', 'temperate', 'continental', 'arctic', 'desert'],
    default: 'tropical'
  },
  language: [String],
  currency: String,
  timezone: String,
  images: [String],
  videos: [String],
  attractions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Attraction'
  }],
  accommodations: [{
    name: String,
    type: {
      type: String,
      enum: ['hotel', 'hostel', 'resort', 'apartment', 'homestay']
    },
    priceRange: {
      min: Number,
      max: Number
    },
    rating: Number,
    address: String,
    amenities: [String]
  }],
  restaurants: [{
    name: String,
    cuisine: String,
    priceRange: {
      min: Number,
      max: Number
    },
    rating: Number,
    address: String,
    specialties: [String]
  }],
  transportation: {
    airport: {
      name: String,
      code: String,
      distance: Number
    },
    publicTransport: [String],
    carRental: Boolean,
    taxi: Boolean
  },
  safety: {
    level: {
      type: String,
      enum: ['very_safe', 'safe', 'moderate', 'caution', 'unsafe'],
      default: 'safe'
    },
    notes: [String]
  },
  tags: [String],
  popularity: {
    type: Number,
    default: 0
  },
  rating: {
    average: { type: Number, default: 0 },
    count: { type: Number, default: 0 }
  },
  reviews: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    rating: Number,
    comment: String,
    createdAt: { type: Date, default: Date.now }
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

destinationSchema.index({ location: '2dsphere' });
destinationSchema.index({ category: 1, popularity: -1 });
destinationSchema.index({ country: 1, city: 1 });
destinationSchema.index(
  { name: 'text', description: 'text', tags: 'text' },
  { default_language: 'none', language_override: 'language_field_that_does_not_exist' }
);
destinationSchema.index({ rating: -1 });
destinationSchema.index({ isActive: 1 });

destinationSchema.pre('save', function (next) {
  this.normalizedName = normalizeDestinationName(this.name);

  if (this.reviews && this.reviews.length > 0) {
    const totalRating = this.reviews.reduce((sum, review) => sum + review.rating, 0);
    this.rating.average = totalRating / this.reviews.length;
    this.rating.count = this.reviews.length;
  }

  next();
});

destinationSchema.statics.normalizeName = normalizeDestinationName;

module.exports = mongoose.model('Destination', destinationSchema);
