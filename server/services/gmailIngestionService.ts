// Gmail Ingestion Service
// Listens for/parses incoming emails to ultragltichsupport@gmail.com and triggers AI triage pipeline

import { supportStore, SupportTicket } from './supportStore';
import { geminiSupportService } from './geminiSupportService';
import { knowledgeBaseStore } from './knowledgeBaseStore';

export interface RawEmailInput {
  messageId?: string;
  senderName: string;
  senderEmail: string;
  recipientEmail?: string;
  subject: string;
  body: string;
  receivedAt?: string;
  headers?: Record<string, string>;
}

export interface IngestionResult {
  success: boolean;
  ticket: SupportTicket;
  triage: any;
  risk: any;
  replySent: boolean;
  replyMessage?: string;
  details: string;
}

export class GmailIngestionService {
  private targetInbox = 'ultragltichsupport@gmail.com';

  /**
   * Process a single incoming raw email sent to ultragltichsupport@gmail.com
   */
  public async ingestEmail(email: RawEmailInput): Promise<IngestionResult> {
    const recipient = email.recipientEmail || this.targetInbox;
    console.log(`[GmailIngestionService] Ingesting email for ${recipient} from ${email.senderEmail} - Subject: "${email.subject}"`);

    // 1. Risk Analysis via geminiSupportService
    const risk = await geminiSupportService.detectRisk(email.body);

    // 2. Email Triage via geminiSupportService
    const triage = await geminiSupportService.triageEmail({
      subject: email.subject,
      body: email.body,
      senderEmail: email.senderEmail,
      senderName: email.senderName
    });

    // Determine initial status & priority
    const isEscalated = risk.escalationRequired || !triage.automationEligible || risk.riskLevel === 'high' || risk.riskLevel === 'critical';
    const status = isEscalated ? 'pending_human' : 'ai_handling';
    const priority = risk.riskLevel === 'critical' ? 'urgent' : (triage.priority || 'medium');

    // 3. Create Support Ticket Entry
    const ticket = supportStore.createTicket(
      {
        senderEmail: email.senderEmail,
        senderName: email.senderName || email.senderEmail.split('@')[0],
        subject: email.subject,
        status,
        priority,
        category: triage.category as any,
        riskLevel: risk.riskLevel as any,
        summary: triage.summary,
        keyEntities: triage.keyEntities,
        sentiment: triage.sentiment as any,
        suggestedAction: triage.suggestedAction,
        autoReplied: !isEscalated,
        escalatedToHuman: isEscalated,
        escalationReason: risk.escalationReason || (isEscalated ? 'Triage automation rule escalation' : undefined),
        source: 'email',
        tags: ['gmail_ingest', recipient, ...triage.keyEntities.map(e => e.toLowerCase())]
      },
      email.body
    );

    // 4. Generate & Send AI Response if eligible
    let replySent = false;
    let replyMessage: string | undefined = undefined;

    if (!isEscalated) {
      // Fetch active Knowledge Base articles for grounding
      const kbArticles = knowledgeBaseStore.getAiArticles();

      const aiResponse = await geminiSupportService.generateResponse({
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        userMessage: email.body,
        userName: ticket.senderName,
        agentName: ticket.assignedAgentName,
        category: ticket.category,
        riskLevel: ticket.riskLevel,
        kbArticles
      });

      replyMessage = aiResponse.replyMessage;
      replySent = true;

      // Add message to ticket thread
      supportStore.addMessage({
        ticketId: ticket.id,
        senderType: 'ai_agent',
        senderName: ticket.assignedAgentName,
        body: replyMessage
      });

      supportStore.logAudit(
        ticket.id,
        'GMAIL_AI_AUTO_REPLY',
        ticket.assignedAgentName,
        `Ingested email via Gmail service to ${recipient}. Auto-replied with AI agent grounded on ${aiResponse.referencedKbArticleIds.length} KB articles.`
      );
    } else {
      // Send receipt/acknowledgement message for escalated cases
      replyMessage = `Hello ${ticket.senderName},

Thank you for contacting ULTRA+ Support (${recipient}).

Your inquiry regarding "${ticket.subject}" (#${ticket.ticketNumber}) has been logged and escalated to our Senior Operations & Compliance Team. An administrator will review your message shortly.

Warm regards,
${ticket.assignedAgentName}
ULTRA+ Support
ULTRAGLITCH`;

      supportStore.addMessage({
        ticketId: ticket.id,
        senderType: 'ai_agent',
        senderName: ticket.assignedAgentName,
        body: replyMessage
      });

      supportStore.logAudit(
        ticket.id,
        'GMAIL_ESCALATED_HUMAN',
        'System Ingestion',
        `Ingested high-risk email via Gmail service (${recipient}). Flagged for human admin review. Reason: ${risk.escalationReason || 'High risk content'}`
      );
    }

    return {
      success: true,
      ticket,
      triage,
      risk,
      replySent,
      replyMessage,
      details: `Processed email from ${email.senderEmail} to ${recipient}. Created ticket ${ticket.ticketNumber}.`
    };
  }

  /**
   * Simulate or execute batch inbox sync for ultragltichsupport@gmail.com
   */
  public async syncInbox(): Promise<{
    inbox: string;
    emailsProcessed: number;
    ticketsCreated: number;
    results: IngestionResult[];
  }> {
    const mockInboxBatch: RawEmailInput[] = [
      {
        messageId: `msg_${Date.now()}_1`,
        senderName: 'David Miller',
        senderEmail: 'david.m@gmail.com',
        subject: 'Subtitles out of sync on mobile player',
        body: 'Hello support, when I watch anime titles with English subtitles on my phone, the text trails 3 seconds behind the voice audio.'
      },
      {
        messageId: `msg_${Date.now()}_2`,
        senderName: 'Legal Media Compliance LLC',
        senderEmail: 'compliance@media-legal.com',
        subject: 'DMCA Infringement Notification & Take Down Notice',
        body: 'Formal DMCA demand notice. Unauthorized streaming of copyrighted broadcast media detected on URL references. Immediate removal required under 17 U.S.C. 512.'
      }
    ];

    const results: IngestionResult[] = [];
    for (const email of mockInboxBatch) {
      const res = await this.ingestEmail(email);
      results.push(res);
    }

    const ticketsCreated = results.length;
    supportStore.recordEmailSync(this.targetInbox, mockInboxBatch.length, ticketsCreated, 'success', `Synced inbox for ${this.targetInbox}.`);

    return {
      inbox: this.targetInbox,
      emailsProcessed: mockInboxBatch.length,
      ticketsCreated,
      results
    };
  }
}

export const gmailIngestionService = new GmailIngestionService();
