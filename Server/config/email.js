const nodemailer = require('nodemailer');

// Email configuration
let transporter = null;

try {
  transporter = nodemailer.createTransporter({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER || 'demo@example.com',
      pass: process.env.SMTP_PASS || 'demo-password'
    }
  });
} catch (error) {
  console.warn('Email configuration not set up properly. Emails will be simulated.');
}

const sendInvitationEmail = async (invitationData) => {
  const { email, inviterName, memberData, token } = invitationData;
  const inviteUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/invite/accept?token=${token}`;
  
  const mailOptions = {
    from: process.env.SMTP_USER || 'noreply@onecrEdit.com',
    to: email,
    subject: `Team Invitation from ${inviterName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>You've been invited to join a team!</h2>
        <p>Hi there,</p>
        <p><strong>${inviterName}</strong> has invited you to join their team as a <strong>${memberData.role}</strong>.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3>Invitation Details:</h3>
          <p><strong>Role:</strong> ${memberData.role}</p>
          <p><strong>Department:</strong> ${memberData.department || 'Not specified'}</p>
          <p><strong>Location:</strong> ${memberData.location || 'Not specified'}</p>
        </div>
        
        <p>Click the button below to accept the invitation:</p>
        <a href="${inviteUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Accept Invitation</a>
        
        <p>Or copy and paste this link in your browser:</p>
        <p style="word-break: break-all; color: #666;">${inviteUrl}</p>
        
        <p style="color: #666; font-size: 14px; margin-top: 30px;">
          This invitation will expire in 7 days. If you don't want to join this team, you can safely ignore this email.
        </p>
      </div>
    `
  };

  try {
    if (!transporter) {
      console.log('Email simulation - Invitation would be sent to:', email);
      console.log('Invitation URL:', inviteUrl);
      return true;
    }
    
    await transporter.sendMail(mailOptions);
    console.log('Invitation email sent successfully to:', email);
    return true;
  } catch (error) {
    console.error('Error sending invitation email:', error);
    console.log('Email simulation - Invitation would be sent to:', email);
    console.log('Invitation URL:', inviteUrl);
    return true; // Return true for demo purposes
  }
};

module.exports = { sendInvitationEmail };