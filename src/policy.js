// Customer-specific header names, exclusions, reminders and advice.
// Replace this policy when deploying for a different hiring workflow.
(function (root) {
  'use strict';
  const config = {
    columns: {
      name: 'Candidate Name',
      email: 'Email',
      job: 'Job Title',
      manager: 'Hiring Manager',
      status: 'Status',
      date: 'Status Date'
    },
    rules: {
      'Assessment Completed': {
        minDays: 3,
        reason: 'No recorded change since assessment completion.',
        action: 'Review the assessment and contact history. Call if needed.'
      },
      'Interview Requested': {
        minDays: 3,
        reason: 'No booking shown in the export.',
        action: 'Check for a booking before resending the invitation.'
      },
      'New candidate': {
        minDays: 8,
        reason: 'Still listed as a new application.',
        action: 'Review the application and choose the next step.'
      },
      'Send Assessment': {
        minDays: 8,
        reason: 'Assessment stage unchanged.',
        action: 'Verify that the invitation went out before sending a reminder.'
      },
      'Interview Scheduled': {
        minDays: 8,
        reason: 'Still listed as scheduled.',
        action: 'Check the appointment date. If it has passed, update the outcome.'
      },
      'Offer Sent': {
        minDays: 8,
        reason: 'No recorded change since the offer.',
        action: 'Check the response deadline before following up.'
      },
      Rejected: { closed: true }
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = config;
  else root.HiringPolicy = config;
})(globalThis);
