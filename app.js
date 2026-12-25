// Passenger entry point fallback for cPanel
// Default cPanel "Setup Node.js App" looks for app.js
process.env.NODE_ENV = 'production';
require('./server.js');
