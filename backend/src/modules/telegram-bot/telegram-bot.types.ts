/** The parts of the Telegram Bot API objects this module reads. */
export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  language_code?: string;
  is_bot?: boolean;
}

export interface TelegramContact {
  phone_number: string;
  first_name?: string;
  last_name?: string;
  /** Telegram id of the contact's owner; absent for a contact from the address book. */
  user_id?: number;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string };
  text?: string;
  contact?: TelegramContact;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}
