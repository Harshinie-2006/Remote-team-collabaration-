// Quick debug script to test the project creation endpoint
const axios = require('axios');

// Configure axios to include credentials
axios.defaults.withCredentials = true;

async function testProjectCreation() {
  try {
    // First, try to check authentication
    console.log('Testing authentication...');
    const authResponse = await axios.get('http://localhost:8001/api/auth/me');
    console.log('Auth successful:', authResponse.data);
    
    // Then try to create a project
    console.log('Testing project creation...');
    const projectData = {
      name: "Test Project",
      description: "Test Description",
      deadline: "2024-12-31"
    };
    
    const projectResponse = await axios.post('http://localhost:8001/api/projects', projectData);
    console.log('Project created successfully:', projectResponse.data);
    
  } catch (error) {
    console.error('Error details:');
    console.error('Status:', error.response?.status);
    console.error('Message:', error.response?.data);
    console.error('Full error:', error.message);
  }
}

testProjectCreation();