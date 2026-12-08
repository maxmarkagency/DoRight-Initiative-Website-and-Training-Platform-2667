import supabase from '../lib/supabase';

export const TIERS = {
  tier_1: {
    key: 'tier_1',
    label: 'Tier 1',
    name: 'Tier 1 (Personal Advocate)',
    description: 'Lead by personal example within your daily routine and share monthly impact stories.',
    focus: 'Lead by personal example within your daily routine.',
    action: 'Share at least 1 personal impact story per month.',
    progression: '12 months of consistent tracking unlocks advancement to Tier 2.',
    badgeClass: 'bg-blue-100 text-blue-800 border border-blue-200',
    color: '#005BBB',
  },
  tier_2: {
    key: 'tier_2',
    label: 'Tier 2',
    name: 'Tier 2 (Movement Champion)',
    description: 'Public outreach, social media campaigns, and community events.',
    focus: 'Public outreach, social media campaigns, and community events.',
    action: 'Share 2 monthly campaign posts & attend 1 quarterly community event.',
    progression: '12 months of proven impact unlocks advancement to Tier 3.',
    badgeClass: 'bg-purple-100 text-purple-800 border border-purple-200',
    color: '#6B46C1',
  },
  tier_3: {
    key: 'tier_3',
    label: 'Tier 3',
    name: 'Tier 3 (Strategic Leader)',
    description: 'Driving organizational strategy and operations across specialized sub-committees.',
    focus: 'Driving organizational strategy and operations across specialized sub-committees.',
    action: 'Maintain 70% committee meeting attendance and deliver assigned monthly tasks in your sub-committees.',
    progression: 'Core leadership driving nationwide transformation.',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    color: '#047857',
  },
  tier_4: {
    key: 'tier_4',
    label: 'Tier 4',
    name: 'Tier 4 (Foundational Leader)',
    description: 'Restricted, non-transition governance tier for trustee-appointed leaders, governance directors, and founding advisors.',
    focus: 'High-Level Governance, Policy Direction, Financial Stewardship & Advisory Leadership.',
    action: 'Serve on the Advisory Council and Keystone Executive Board.',
    progression: 'Restricted Governance Lifetime Appointment.',
    badgeClass: 'bg-amber-100 text-amber-900 border border-amber-300',
    color: '#B45309',
  }
};

export const TIER_KEYS = ['tier_1', 'tier_2', 'tier_3', 'tier_4'];

export const getActiveSubCommittees = async () => {
  try {
    const { data, error } = await supabase
      .from('sub_committees')
      .select('id, name')
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error loading sub-committees:', error);
    return [];
  }
};

export const getSubCommitteeDetails = async () => {
  try {
    const { data, error } = await supabase
      .from('sub_committees')
      .select('id, name, description')
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error loading sub-committee details:', error);
    return [];
  }
};

const buildAdminNotes = (interest, message) => {
  const lines = [];
  if (interest) lines.push(`Interest: ${interest}`);
  if (message) lines.push(`Message: ${message}`);
  return lines.length > 0 ? lines.join('\n') : null;
};

const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
  });

export const checkLeadDuplicate = async ({ email, phone }) => {
  try {
    const cleanEmail = email ? email.trim().toLowerCase() : '';
    const cleanPhone = phone ? phone.trim() : '';

    if (!cleanEmail && !cleanPhone) {
      return { isDuplicate: false };
    }

    const { data, error } = await supabase.functions.invoke('submit-lead', {
      body: {
        action: 'check_duplicate',
        email: cleanEmail,
        phone: cleanPhone
      }
    });

    if (error) {
      console.warn('checkLeadDuplicate error:', error);
      return { isDuplicate: false };
    }

    return data || { isDuplicate: false };
  } catch (err) {
    console.warn('checkLeadDuplicate invocation failed:', err);
    return { isDuplicate: false };
  }
};

/**
 * Confirms if a member is registered in Tier 3 (Strategic Leader) before granting access to sub-committees.
 */
export const verifyTier3Member = async ({ membershipId, email }) => {
  try {
    const { data, error } = await supabase.functions.invoke('submit-lead', {
      body: {
        action: 'verify_tier3',
        membershipId: membershipId ? membershipId.trim() : null,
        email: email ? email.trim().toLowerCase() : null
      }
    });

    if (error) {
      let errBody = null;
      if (error.context && typeof error.context.json === 'function') {
        try {
          errBody = await error.context.json();
        } catch (e) {}
      }
      return {
        eligible: false,
        error: errBody?.error || 'VERIFICATION_FAILED',
        currentTier: errBody?.currentTier || null,
        currentTierLabel: errBody?.currentTierLabel || null,
        member: errBody?.member || null,
        message: errBody?.message || error.message || 'Unable to verify membership tier.'
      };
    }

    return data || { eligible: false, message: 'No response from verification server.' };
  } catch (err) {
    return {
      eligible: false,
      error: 'VERIFICATION_ERROR',
      message: err.message || 'Failed to connect to verification server.'
    };
  }
};

/**
 * Verifies Tier 3 standing and updates the member's sub_committee_id.
 */
export const joinSubCommittee = async ({ membershipId, email, fullName, phone, subCommitteeId, subCommitteeName }) => {
  try {
    const { data, error } = await supabase.functions.invoke('submit-lead', {
      body: {
        action: 'join_subcommittee',
        membershipId: membershipId ? membershipId.trim() : null,
        email: email ? email.trim().toLowerCase() : null,
        fullName: fullName ? fullName.trim() : null,
        phone: phone ? phone.trim() : null,
        subCommitteeId,
        subCommitteeName
      }
    });

    if (error) {
      let errBody = null;
      if (error.context && typeof error.context.json === 'function') {
        try {
          errBody = await error.context.json();
        } catch (e) {}
      }
      const customErr = new Error(errBody?.message || error.message || 'Unable to join sub-committee.');
      customErr.code = errBody?.error || 'JOIN_FAILED';
      customErr.currentTier = errBody?.currentTier || null;
      customErr.currentTierLabel = errBody?.currentTierLabel || null;
      customErr.member = errBody?.member || null;
      throw customErr;
    }

    return data;
  } catch (err) {
    throw err;
  }
};

export const submitLead = async ({ fullName, email, phone, interest, message, subCommitteeId = null, photoFile, tier = 'tier_1', source = 'website', additionalNotes = '', turnstileToken = null }) => {
  let photoPreview = null;
  let photoBase64 = null;
  let photoExt = 'jpg';
  let photoMime = 'image/jpeg';

  if (photoFile) {
    try {
      photoPreview = URL.createObjectURL(photoFile);
    } catch (e) {
      console.warn('Could not generate object URL for preview', e);
    }

    try {
      photoBase64 = await fileToBase64(photoFile);
      photoExt = photoFile.name ? photoFile.name.split('.').pop() : 'jpg';
      photoMime = photoFile.type || 'image/jpeg';
    } catch (e) {
      console.warn('Could not encode photo to base64', e);
    }
  }

  const now = new Date().toISOString();
  const fallbackMembershipId = `DRAI-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // 1. Primary path: Use submit-lead Edge Function (service role bypasses RLS, enforces duplicate limits, and saves photo)
  try {
    const { data: funcData, error: funcError } = await supabase.functions.invoke('submit-lead', {
      body: {
        fullName,
        email,
        phone: phone || null,
        interest: interest || null,
        message: message || null,
        subCommitteeId: subCommitteeId || null,
        photoBase64,
        photoExt,
        photoMime,
        tier,
        source,
        turnstileToken
      }
    });

    if (!funcError && funcData?.lead) {
      return {
        ...funcData.lead,
        photo_preview: photoPreview || funcData.lead.photo_public_url || null
      };
    }

    if (funcError) {
      // Check if the edge function rejected due to duplicate registration
      let errBody = null;
      if (funcError.context && typeof funcError.context.json === 'function') {
        try {
          errBody = await funcError.context.json();
        } catch (e) {
          // ignore parsing error
        }
      }

      if (
        errBody?.error === 'DUPLICATE_REGISTRATION' ||
        funcError.message?.includes('DUPLICATE_REGISTRATION') ||
        errBody?.duplicateField
      ) {
        const duplicateField = errBody?.duplicateField || (errBody?.message?.includes('phone') ? 'phone' : 'email');
        const dupError = new Error(
          errBody?.message ||
          `An advocate with this ${duplicateField === 'phone' ? 'phone number' : 'email address'} is already registered. Each member can only join once. If you need assistance or want to access your membership card, please contact admin@doright.ng.`
        );
        dupError.code = 'DUPLICATE_REGISTRATION';
        dupError.duplicateField = duplicateField;
        throw dupError; // NEVER proceed to fallback insert on duplicate!
      }

      // Check if edge function rejected due to Turnstile bot check
      const errMsg = errBody?.error || funcError.message || '';
      if (
        funcError.status === 403 ||
        errMsg.toLowerCase().includes('turnstile') ||
        errMsg.toLowerCase().includes('bot verification') ||
        errMsg.toLowerCase().includes('challenge failed')
      ) {
        const botError = new Error(errMsg || 'Bot security verification failed. Please refresh and try again.');
        botError.code = 'BOT_VERIFICATION_FAILED';
        throw botError; // NEVER proceed to fallback insert on bot failure!
      }

      console.warn('submit-lead function returned non-duplicate error, evaluating fallback:', funcError);
    }
  } catch (funcErr) {
    if (
      funcErr.code === 'DUPLICATE_REGISTRATION' ||
      funcErr.code === 'BOT_VERIFICATION_FAILED' ||
      funcErr.message?.includes('already registered') ||
      funcErr.message?.toLowerCase().includes('turnstile') ||
      funcErr.message?.toLowerCase().includes('bot verification')
    ) {
      throw funcErr; // Re-throw immediately to Join form UI!
    }
    console.warn('submit-lead function invocation error, using resilient fallback:', funcErr);
  }

  // 2. Resilient fallback path: Direct insert without .select() (prevents 401 unauthenticated select crash)
  const isTier4 = tier === 'tier_4';
  const effectiveAdminNotes = additionalNotes
    ? `${buildAdminNotes(interest, message)}\n${additionalNotes}`
    : buildAdminNotes(interest, message);

  const localLead = {
    full_name: fullName,
    email,
    phone: phone || null,
    sub_committee_id: subCommitteeId || null,
    source,
    tier,
    tier_1_at: now,
    ...(isTier4 ? { tier_4_at: now } : {}),
    membership_id: fallbackMembershipId,
    status: isTier4 ? 'active' : 'pending_review',
    admin_notes: effectiveAdminNotes,
    created_at: now
  };

  const { error: insertError } = await supabase
    .from('leads')
    .insert(localLead);

  if (insertError) {
    if (
      insertError.code === '23505' ||
      insertError.message?.includes('duplicate') ||
      insertError.message?.includes('unique')
    ) {
      const dupError = new Error('An advocate with this email address or phone number is already registered. Each member can only join once.');
      dupError.code = 'DUPLICATE_REGISTRATION';
      throw dupError;
    }

    // Check if failure is due to database check constraint (source/status) or anon RLS policy
    const isConstraintOrRLSError =
      insertError.code === '23514' ||
      insertError.code === '42501' ||
      insertError.message?.includes('check constraint') ||
      insertError.message?.includes('leads_source_check') ||
      insertError.message?.includes('leads_status_check') ||
      insertError.message?.includes('row-level security');

    const safeSource = isConstraintOrRLSError ? 'website' : source;
    const safeStatus = isConstraintOrRLSError ? 'pending_review' : (isTier4 ? 'active' : 'pending_review');
    const safeAdminNotes = isConstraintOrRLSError
      ? `[System Record: Source '${source}' | Tier '${tier}']\n${effectiveAdminNotes || ''}`
      : effectiveAdminNotes;

    const retryPayload = {
      full_name: fullName,
      email,
      phone: phone || null,
      sub_committee_id: subCommitteeId || null,
      source: safeSource,
      tier,
      tier_1_at: now,
      ...(isTier4 ? { tier_4_at: now } : {}),
      status: safeStatus,
      admin_notes: safeAdminNotes
    };

    const { error: retryError } = await supabase
      .from('leads')
      .insert(retryPayload);

    if (retryError) {
      if (
        retryError.code === '23505' ||
        retryError.message?.includes('duplicate') ||
        retryError.message?.includes('unique')
      ) {
        const dupError = new Error('An advocate with this email address or phone number is already registered. Each member can only join once.');
        dupError.code = 'DUPLICATE_REGISTRATION';
        throw dupError;
      }

      // If still failing, attempt the absolute minimal canonical payload
      if (retryError.code === '23514' || retryError.code === '42501' || retryError.message?.includes('check constraint')) {
        const { error: finalError } = await supabase
          .from('leads')
          .insert({
            full_name: fullName,
            email,
            phone: phone || null,
            source: 'website',
            status: 'new',
            tier: 'tier_1',
            admin_notes: `[Tier 4 Application | Original Source: ${source}]\n${effectiveAdminNotes || ''}`
          });
        if (finalError) throw finalError;
      } else {
        throw retryError;
      }
    }
  }

  // Trigger welcome email asynchronously
  try {
    supabase.functions.invoke('send-lead-welcome-email', {
      body: {
        type: 'INSERT',
        table: 'leads',
        record: {
          ...localLead,
          interest
        }
      }
    })
      .then(({ data: emailData, error: emailErr }) => {
        if (emailErr || emailData?.success === false) {
          console.warn('Welcome email trigger warning:', emailErr || emailData);
        }
      })
      .catch((err) => console.warn('Welcome email trigger warning:', err));
  } catch (e) {
    // Non-blocking
  }

  return {
    ...localLead,
    photo_preview: photoPreview
  };
};

/**
 * Dedicated submission handler for Tier 4 Foundational Leaders
 */
export const submitFoundationLead = async ({
  fullName,
  email,
  phone,
  governanceRole,
  organization,
  vision,
  photoFile,
  turnstileToken = null
}) => {
  const notes = [
    governanceRole ? `Governance Role: ${governanceRole}` : null,
    organization ? `Organization/Affiliation: ${organization}` : null,
    vision ? `Vision / Statement: ${vision}` : null,
  ].filter(Boolean).join('\n');

  return submitLead({
    fullName,
    email,
    phone,
    interest: governanceRole || 'Foundational Governance',
    message: vision || 'Foundational Leader Registration',
    tier: 'tier_4',
    source: 'foundation_portal',
    additionalNotes: notes,
    photoFile,
    turnstileToken
  });
};

export const DEFAULT_TIER_WHATSAPP_LINKS = {
  tier_1: 'https://chat.whatsapp.com/CuwrXFIM8Ry2DZUImaHIxn?s=cl&p=i&ilr=4&amv=1',
  tier_2: 'https://chat.whatsapp.com/DoRightTier2Champions',
  tier_3: 'https://chat.whatsapp.com/DoRightTier3Leaders'
};

export const getTierWhatsAppLinks = async () => {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'tier_whatsapp_links')
      .maybeSingle();

    if (error) throw error;
    return {
      ...DEFAULT_TIER_WHATSAPP_LINKS,
      ...(data?.setting_value || {})
    };
  } catch (err) {
    console.error('Error fetching tier WhatsApp links:', err);
    return DEFAULT_TIER_WHATSAPP_LINKS;
  }
};

export const saveTierWhatsAppLinks = async (links) => {
  const merged = {
    ...DEFAULT_TIER_WHATSAPP_LINKS,
    ...links
  };

  const { error } = await supabase
    .from('site_settings')
    .upsert({
      setting_key: 'tier_whatsapp_links',
      setting_value: merged,
      setting_type: 'json',
      description: 'WhatsApp community group links for each member tier',
      updated_at: new Date().toISOString()
    }, { onConflict: 'setting_key' });

  if (error) throw error;
  return merged;
};

/**
 * Sends a tier promotion/transition notification email to a member.
 */
export const sendTierNotificationEmail = async ({ lead, toTier, fromTier = null, customNotes = null }) => {
  try {
    const whatsappLinks = await getTierWhatsAppLinks();
    const whatsappGroupUrl = whatsappLinks[toTier] || whatsappLinks.tier_1;

    const { data, error } = await supabase.functions.invoke('send-lead-welcome-email', {
      body: {
        action: 'TIER_TRANSITION',
        toTier,
        fromTier,
        customNotes,
        whatsappGroupUrl,
        lead: {
          id: lead.id,
          membership_id: lead.membership_id,
          full_name: lead.full_name,
          email: lead.email,
          tier: toTier
        }
      }
    });

    if (error) {
      console.warn('Tier notification email invocation returned error:', error);
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err) {
    console.error('Error dispatching tier notification email:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Dispatches official member reminder emails:
 * - 'CARD_DOWNLOAD_REMINDER': Advocacy Card Claim / Download (Tier 1)
 * - 'MONTHLY_STORY_REMINDER': Monthly Impact Story Reminder (Tier 1)
 * - 'ANNUAL_RENEWAL_CHECKIN': Annual Renewal & Engagement Check-in (Tier 1)
 * - 'TIER2_RENEWAL_REMINDER': Tier 2 Movement Champions Renewal (1 Month, Weekly, Overdue)
 * - 'TIER3_RENEWAL_REMINDER': Tier 3+ Strategic Leaders Renewal (3 Months, 2 Months, 1 Month, Weekly, Overdue)
 */
export const sendMemberReminderEmail = async ({
  lead,
  reminderType,
  customNotes = null,
  completionRate = null,
  submittedCount = null,
  renewalDate = null,
  reminderStage = null,
  weeksLeft = null,
  paymentUrl = null,
}) => {
  if (!lead || !lead.email) {
    return { success: false, error: 'Member email is required' };
  }

  try {
    const whatsappLinks = await getTierWhatsAppLinks();
    const whatsappGroupUrl = whatsappLinks[lead.tier] || whatsappLinks.tier_1;

    const { data, error } = await supabase.functions.invoke('send-lead-welcome-email', {
      body: {
        action: reminderType,
        customNotes,
        customMessage: customNotes,
        completionRate,
        submittedCount,
        whatsappGroupUrl,
        renewalDate,
        reminderStage,
        weeksLeft,
        paymentUrl,
        lead: {
          id: lead.id,
          membership_id: lead.membership_id,
          full_name: lead.full_name,
          email: lead.email,
          tier: lead.tier || 'tier_1',
        },
      },
    });

    if (error) {
      console.warn(`Reminder ${reminderType} invocation returned error:`, error);
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err) {
    console.error(`Error sending reminder ${reminderType}:`, err);
    return { success: false, error: err.message };
  }
};

/**
 * Updates a member's tier and optionally dispatches an automated notification email.
 */
export const updateLeadTier = async ({
  lead,
  newTier,
  adminNotes = '',
  sendEmail = true,
  customEmailNotes = ''
}) => {
  if (!lead || !newTier) throw new Error('Lead and newTier are required');

  const now = new Date().toISOString();
  const updates = {
    tier: newTier,
    admin_notes: adminNotes.trim() ? adminNotes.trim() : null
  };

  // Stamp tier milestone timestamps
  if (newTier === 'tier_1' && !lead.tier_1_at) {
    updates.tier_1_at = now;
  } else if (newTier === 'tier_2' && !lead.tier_2_at) {
    updates.tier_2_at = now;
  } else if (newTier === 'tier_3' && !lead.tier_3_at) {
    updates.tier_3_at = now;
  } else if (newTier === 'tier_4' && !lead.tier_4_at) {
    updates.tier_4_at = now;
  }

  const { error: dbError } = await supabase
    .from('leads')
    .update(updates)
    .eq('id', lead.id);

  if (dbError) throw dbError;

  let emailResult = null;
  if (sendEmail && lead.email) {
    emailResult = await sendTierNotificationEmail({
      lead,
      toTier: newTier,
      fromTier: lead.tier || 'tier_1',
      customNotes: customEmailNotes
    });
  }

  return { success: true, emailResult };
};

/**
 * Approves a pending_review registration: activates the member and sends the welcome email.
 */
export const approveLead = async (lead) => {
  if (!lead?.id) throw new Error('Lead is required');

  const { data, error } = await supabase
    .from('leads')
    .update({ status: 'active' })
    .eq('id', lead.id)
    .select()
    .single();

  if (error) throw error;

  try {
    const { data: emailData, error: emailErr } = await supabase.functions.invoke('send-lead-welcome-email', {
      body: { type: 'INSERT', record: data }
    });
    if (emailErr || emailData?.success === false) {
      console.warn('Welcome email trigger warning on approval:', emailErr || emailData);
    }
  } catch (err) {
    console.warn('Welcome email trigger warning on approval:', err);
  }

  return data;
};

/**
 * Rejects a pending_review registration.
 */
export const rejectLead = async (leadId) => {
  if (!leadId) throw new Error('Lead ID is required');

  const { data, error } = await supabase
    .from('leads')
    .update({ status: 'rejected' })
    .eq('id', leadId)
    .select()
    .single();

  if (error) throw error;
  return data;
};

/**
 * Deletes / removes a member lead from the database and cleans up their uploaded photo if present.
 */
export const deleteLead = async (leadId) => {
  if (!leadId) throw new Error('Lead ID is required for deletion');

  // Attempt to clean up lead photo from storage
  try {
    const { data: lead } = await supabase
      .from('leads')
      .select('photo_url')
      .eq('id', leadId)
      .maybeSingle();

    if (lead?.photo_url) {
      await supabase.storage.from('lead-photos').remove([lead.photo_url]);
    }
  } catch (err) {
    console.warn('Could not clean up lead photo on deletion:', err);
  }

  const { data, error } = await supabase
    .from('leads')
    .delete()
    .eq('id', leadId)
    .select();

  if (error) throw error;
  return { success: true, id: leadId, data };
};

/**
 * Batch deletes multiple member leads from database and cleans up their uploaded photos from storage.
 */
export const deleteLeads = async (leadIds) => {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    return { success: true, count: 0 };
  }

  // 1. Attempt batch photo cleanup from storage
  try {
    const { data: leadsWithPhotos } = await supabase
      .from('leads')
      .select('photo_url')
      .in('id', leadIds);

    const photoPaths = (leadsWithPhotos || [])
      .map((l) => l.photo_url)
      .filter((url) => url && !url.startsWith('http') && !url.startsWith('data:'));

    if (photoPaths.length > 0) {
      await supabase.storage.from('lead-photos').remove(photoPaths);
    }
  } catch (err) {
    console.warn('Batch photo cleanup warning on deleteLeads:', err);
  }

  // 2. Batch delete rows from database
  const { data, error } = await supabase
    .from('leads')
    .delete()
    .in('id', leadIds)
    .select();

  if (error) throw error;
  return { success: true, count: leadIds.length, data };
};

/**
 * Batch approves multiple pending_review registrations: activates members and dispatches welcome emails.
 */
export const approveLeads = async (leadsToApprove) => {
  if (!Array.isArray(leadsToApprove) || leadsToApprove.length === 0) return [];
  const ids = leadsToApprove.map((l) => l.id);

  const { data, error } = await supabase
    .from('leads')
    .update({ status: 'active' })
    .in('id', ids)
    .select();

  if (error) throw error;

  // Dispatch welcome emails
  for (const lead of leadsToApprove) {
    try {
      const { data: emailData, error: emailErr } = await supabase.functions.invoke('send-lead-welcome-email', {
        body: { type: 'INSERT', record: { ...lead, status: 'active' } }
      });
      if (emailErr || emailData?.success === false) {
        console.warn('Batch welcome email trigger warning for lead:', lead.id, emailErr || emailData);
      }
    } catch (err) {
      console.warn('Batch welcome email trigger warning for lead:', lead.id, err);
    }
  }

  return data;
};

/**
 * Batch rejects multiple pending_review registrations.
 */
export const rejectLeads = async (leadIds) => {
  if (!Array.isArray(leadIds) || leadIds.length === 0) return [];

  const { data, error } = await supabase
    .from('leads')
    .update({ status: 'rejected' })
    .in('id', leadIds)
    .select();

  if (error) throw error;
  return data;
};

/**
 * Updates a member's monthly impact story submission status for a specific month (e.g. "2026-08": true/false).
 */
export const updateLeadImpactSubmission = async (leadId, monthKey, isSubmitted) => {
  if (!leadId || !monthKey) throw new Error('leadId and monthKey are required');

  // Fetch current submissions
  const { data: currentLead, error: fetchErr } = await supabase
    .from('leads')
    .select('id, impact_submissions')
    .eq('id', leadId)
    .single();

  if (fetchErr) throw fetchErr;

  const currentSubmissions = currentLead?.impact_submissions || {};
  const updatedSubmissions = {
    ...currentSubmissions,
    [monthKey]: !!isSubmitted
  };

  const { data, error: updateErr } = await supabase
    .from('leads')
    .update({ impact_submissions: updatedSubmissions })
    .eq('id', leadId)
    .select()
    .single();

  if (updateErr) throw updateErr;
  return { success: true, impact_submissions: updatedSubmissions, data };
};

