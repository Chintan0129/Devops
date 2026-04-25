require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const promClient = require('prom-client');
const Command = require('./models/Command');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Prometheus metrics
const collectDefaultMetrics = promClient.collectDefaultMetrics;
collectDefaultMetrics({ register: promClient.register });

// Custom metric: count of added commands
const commandsAddedCounter = new promClient.Counter({
  name: 'commands_added_total',
  help: 'Total number of commands added to the cheat sheet'
});

// Structured logging helper
const log = (level, message, meta = {}) => {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta
  }));
};

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database connection state
let dbConnected = false;

// Connect to MongoDB
const connectDB = async () => {
  try {
    if (!process.env.MONGO_URI) {
      log('warn', 'MONGO_URI is not defined. Skipping DB connection.');
      return;
    }
    
    log('info', 'Attempting to connect to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    dbConnected = true;
    log('info', 'Successfully connected to MongoDB Atlas');
  } catch (error) {
    dbConnected = false;
    log('error', 'MongoDB connection error', { error: error.message });
  }
};

mongoose.connection.on('disconnected', () => {
  dbConnected = false;
  log('error', 'MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
  dbConnected = true;
  log('info', 'MongoDB reconnected');
});

connectDB();

// Routes
app.get('/health', (req, res) => {
  // If we require the DB to be up for the app to be healthy
  if (process.env.MONGO_URI && !dbConnected) {
    log('warn', 'Healthcheck failed: Database is disconnected');
    return res.status(503).json({ status: 'error', message: 'Database disconnected' });
  }
  
  res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', promClient.register.contentType);
    res.end(await promClient.register.metrics());
  } catch (err) {
    res.status(500).end(err);
  }
});

// GET all commands
app.get('/api/commands', async (req, res) => {
  try {
    if (!dbConnected) {
      return res.status(503).json({ error: 'Database disconnected' });
    }
    const commands = await Command.find().sort({ createdAt: -1 });
    res.status(200).json(commands);
  } catch (error) {
    log('error', 'Error fetching commands', { error: error.message });
    res.status(500).json({ error: 'Server error fetching commands' });
  }
});

// POST a new command
app.post('/api/commands', async (req, res) => {
  try {
    if (!dbConnected) {
      return res.status(503).json({ error: 'Database disconnected' });
    }
    const newCommand = new Command(req.body);
    const savedCommand = await newCommand.save();
    
    // Increment our custom Prometheus metric
    commandsAddedCounter.inc();
    
    res.status(201).json(savedCommand);
  } catch (error) {
    log('error', 'Error saving command', { error: error.message });
    res.status(400).json({ error: 'Invalid data or server error' });
  }
});

app.get('/projects', (req, res) => {
  res.status(200).json([{ id: 1, name: 'DevOps Portfolio' }]);
});

app.get('/contact', (req, res) => {
  res.status(200).json({ message: 'Contact endpoint active' });
});

// Start server
const server = app.listen(PORT, () => {
  log('info', `Server is running on port ${PORT}`);
});

// Graceful shutdown
const shutdown = () => {
  log('info', 'SIGTERM/SIGINT signal received: closing HTTP server');
  server.close(async () => {
    log('info', 'HTTP server closed');
    if (dbConnected) {
      await mongoose.connection.close();
      log('info', 'MongoDB connection closed');
    }
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
