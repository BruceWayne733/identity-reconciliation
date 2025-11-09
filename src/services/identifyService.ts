import prisma from "../db/client";
import { Contact, IdentifyResponse } from "../types";

export class IdentifyService {
  /**
   * Normalize phone number to string
   */
  private normalizePhoneNumber(phoneNumber?: number | string): string | null {
    if (!phoneNumber) return null;
    return String(phoneNumber);
  }

  /**
   * Normalize email (trim and lowercase)
   */
  private normalizeEmail(email?: string): string | null {
    if (!email) return null;
    return email.trim().toLowerCase() || null;
  }

  /**
   * Find all contacts linked to a primary contact (including the primary itself)
   */
  private async findLinkedContacts(primaryId: number): Promise<Contact[]> {
    const contacts = await prisma.contact.findMany({
      where: {
        OR: [
          { id: primaryId },
          { linkedId: primaryId },
        ],
        deletedAt: null,
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    return contacts as Contact[];
  }

  /**
   * Find the primary contact from any contact ID in the chain
   */
  private async findPrimaryContact(contactId: number): Promise<Contact> {
    let contact = await prisma.contact.findFirst({
      where: {
        id: contactId,
        deletedAt: null,
      },
    }) as Contact;

    if (!contact) {
      throw new Error(`Contact with id ${contactId} not found`);
    }

    // If this is a secondary contact, find the primary
    while (contact.linkPrecedence === "secondary" && contact.linkedId) {
      const primary = await prisma.contact.findFirst({
        where: {
          id: contact.linkedId,
          deletedAt: null,
        },
      }) as Contact;

      if (!primary) break;
      contact = primary;
    }

    return contact;
  }

  /**
   * Find existing contacts by email or phoneNumber
   */
  private async findExistingContacts(
    email: string | null,
    phoneNumber: string | null
  ): Promise<Contact[]> {
    if (!email && !phoneNumber) {
      return [];
    }

    const where: any = {
      deletedAt: null,
      OR: [],
    };

    if (email) {
      where.OR.push({ email });
    }

    if (phoneNumber) {
      where.OR.push({ phoneNumber });
    }

    const contacts = await prisma.contact.findMany({
      where,
    });

    return contacts as Contact[];
  }

  /**
   * Get all unique primary contact IDs from a list of contacts
   */
  private async getUniquePrimaryContacts(contacts: Contact[]): Promise<Contact[]> {
    const primaryIds = new Set<number>();

    for (const contact of contacts) {
      const primary = await this.findPrimaryContact(contact.id);
      primaryIds.add(primary.id);
    }

    const primaries: Contact[] = [];
    for (const id of primaryIds) {
      const primary = await prisma.contact.findFirst({
        where: { id, deletedAt: null },
      }) as Contact;
      if (primary) primaries.push(primary);
    }

    // Sort by createdAt to get the oldest
    primaries.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return primaries;
  }

  /**
   * Link a secondary contact to a primary contact
   */
  private async linkToPrimary(contactId: number, primaryId: number): Promise<void> {
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        linkedId: primaryId,
        linkPrecedence: "secondary",
        updatedAt: new Date(),
      },
    });
  }

  /**
   * Convert a primary contact to secondary and link it
   */
  private async convertPrimaryToSecondary(
    contactId: number,
    primaryId: number
  ): Promise<void> {
    // First, update all secondary contacts that were linked to this contact
    await prisma.contact.updateMany({
      where: { linkedId: contactId },
      data: { linkedId: primaryId },
    });

    // Then convert this contact to secondary
    await this.linkToPrimary(contactId, primaryId);
  }

  /**
   * Create a new contact
   */
  private async createContact(
    email: string | null,
    phoneNumber: string | null,
    linkedId: number | null = null,
    linkPrecedence: "primary" | "secondary" = "primary"
  ): Promise<Contact> {
    const contact = await prisma.contact.create({
      data: {
        email,
        phoneNumber,
        linkedId,
        linkPrecedence,
      },
    });

    return contact as Contact;
  }

  /**
   * Check if a contact already exists with the exact same email and phoneNumber combination
   */
  private async contactExists(
    email: string | null,
    phoneNumber: string | null
  ): Promise<Contact | null> {
    if (!email && !phoneNumber) return null;

    const where: any = { deletedAt: null };

    if (email && phoneNumber) {
      // Exact match: both email AND phoneNumber must match
      where.email = email;
      where.phoneNumber = phoneNumber;
    } else if (email) {
      // Only email provided - check for exact match with null phoneNumber
      where.email = email;
      where.phoneNumber = null;
    } else if (phoneNumber) {
      // Only phoneNumber provided - check for exact match with null email
      where.phoneNumber = phoneNumber;
      where.email = null;
    }

    const contact = await prisma.contact.findFirst({ where });
    return contact as Contact | null;
  }

  /**
   * Main identify method
   */
  async identify(email?: string, phoneNumber?: number | string): Promise<IdentifyResponse> {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedPhone = this.normalizePhoneNumber(phoneNumber);

    // Check if we have at least one identifier
    if (!normalizedEmail && !normalizedPhone) {
      throw new Error("Either email or phoneNumber must be provided");
    }

    // Check if exact contact already exists
    const existingContact = await this.contactExists(normalizedEmail, normalizedPhone);
    if (existingContact) {
      const primary = await this.findPrimaryContact(existingContact.id);
      const linkedContacts = await this.findLinkedContacts(primary.id);
      return this.buildResponse(primary, linkedContacts);
    }

    // Find all contacts that match email or phoneNumber
    const matchingContacts = await this.findExistingContacts(normalizedEmail, normalizedPhone);

    if (matchingContacts.length === 0) {
      // No matching contacts - create a new primary contact
      const newContact = await this.createContact(
        normalizedEmail,
        normalizedPhone,
        null,
        "primary"
      );
      return this.buildResponse(newContact, [newContact]);
    }

    // Find all unique primary contacts from matching contacts
    const primaryContacts = await this.getUniquePrimaryContacts(matchingContacts);

    // Determine the main primary (oldest)
    const mainPrimary = primaryContacts[0];

    // If there are multiple primaries, we need to merge them
    if (primaryContacts.length > 1) {
      // Convert all other primaries to secondary and link to main primary
      for (let i = 1; i < primaryContacts.length; i++) {
        const primaryToConvert = primaryContacts[i];
        if (primaryToConvert.id !== mainPrimary.id) {
          await this.convertPrimaryToSecondary(primaryToConvert.id, mainPrimary.id);
        }
      }
    }

    // Check if we need to create a new secondary contact
    // Create a new contact if the exact combination (email + phoneNumber) doesn't exist
    const linkedContacts = await this.findLinkedContacts(mainPrimary.id);
    
    // Check if exact combination exists
    const exactMatchExists = linkedContacts.some((c) => {
      const emailMatch = normalizedEmail ? c.email === normalizedEmail : c.email === null;
      const phoneMatch = normalizedPhone ? c.phoneNumber === normalizedPhone : c.phoneNumber === null;
      return emailMatch && phoneMatch;
    });

    // Also check if we have new information that doesn't exist in any linked contact
    const emailExists = normalizedEmail
      ? linkedContacts.some((c) => c.email === normalizedEmail)
      : true;
    const phoneExists = normalizedPhone
      ? linkedContacts.some((c) => c.phoneNumber === normalizedPhone)
      : true;

    // Create a new secondary contact if:
    // 1. Exact combination doesn't exist AND
    // 2. We have at least one new piece of information (email or phone that doesn't exist)
    if (!exactMatchExists && (!emailExists || !phoneExists)) {
      // Create a new secondary contact
      await this.createContact(
        normalizedEmail,
        normalizedPhone,
        mainPrimary.id,
        "secondary"
      );
    }

    // Get updated linked contacts
    const updatedLinkedContacts = await this.findLinkedContacts(mainPrimary.id);

    return this.buildResponse(mainPrimary, updatedLinkedContacts);
  }

  /**
   * Build the response object
   */
  private buildResponse(
    primary: Contact,
    linkedContacts: Contact[]
  ): IdentifyResponse {
    // Collect all unique emails (primary first)
    const emails = new Set<string>();
    if (primary.email) emails.add(primary.email);
    linkedContacts.forEach((contact) => {
      if (contact.email && contact.id !== primary.id) {
        emails.add(contact.email);
      }
    });

    // Collect all unique phone numbers (primary first)
    const phoneNumbers = new Set<string>();
    if (primary.phoneNumber) phoneNumbers.add(primary.phoneNumber);
    linkedContacts.forEach((contact) => {
      if (contact.phoneNumber && contact.id !== primary.id) {
        phoneNumbers.add(contact.phoneNumber);
      }
    });

    // Get secondary contact IDs
    const secondaryContactIds = linkedContacts
      .filter((contact) => contact.id !== primary.id)
      .map((contact) => contact.id);

    return {
      contact: {
        primaryContatctId: primary.id,
        emails: Array.from(emails),
        phoneNumbers: Array.from(phoneNumbers),
        secondaryContactIds,
      },
    };
  }
}

export default new IdentifyService();

