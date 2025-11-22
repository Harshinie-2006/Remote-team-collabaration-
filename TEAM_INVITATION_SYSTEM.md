# Team Invitation System

## Overview
The team invitation system allows users to invite team members via email. Invited members must accept the invitation before they appear in the team members list and gain access to projects.

## How It Works

### 1. Sending Invitations
- Navigate to the Team page
- Click "Invite Team Member"
- Fill in the member details (name, email, role, etc.)
- Select projects to assign them to
- Click "Send Invitation"

### 2. Email Notification
- An email is sent to the invited member with:
  - Invitation details (role, department, etc.)
  - Accept invitation link
  - Expiration date (7 days)

### 3. Accepting Invitations
- Invited member clicks the link in the email
- They are redirected to the acceptance page
- Upon acceptance:
  - Team member is created with "active" status
  - Projects are assigned to the member
  - If the member has an existing account, projects are replicated to their workspace
  - Success notification is shown

### 4. Team Member Visibility
- Only team members who have accepted invitations appear in the team list
- Pending invitations are shown in a separate section
- Projects and tasks are only visible to active team members

## Features

### Invitation Status Tracking
- **Pending**: Invitation sent, waiting for response
- **Accepted**: Member joined the team
- **Expired**: Invitation expired (7 days)
- **Rejected**: Member declined (future feature)

### Email Configuration
For production use, configure email settings in `.env`:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
CLIENT_URL=http://localhost:3000
```

### Demo Mode
If email is not configured, the system will:
- Log invitation details to console
- Still create the invitation record
- Show the invitation URL in logs for testing

## API Endpoints

### Send Invitation
```
POST /api/team-invitations
```

### Accept Invitation
```
POST /api/team-invitations/accept/:token
```

### Get Pending Invitations
```
GET /api/team-invitations
```

## Security Features
- Unique tokens for each invitation
- 7-day expiration
- Token validation on acceptance
- Tenant isolation (invitations are tenant-specific)

## Multi-Tenant Support
- Invitations are isolated by tenant
- Projects are replicated across tenants when members accept
- Notifications are created in the appropriate tenant workspace