import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';

@Injectable()
export class MailerService implements OnModuleInit {
  private readonly logger = new Logger(MailerService.name);
  private transporter?: Transporter;

  onModuleInit() {
    const host = process.env.SMTP_HOST;
    const from = process.env.MAIL_FROM;
    if (!host || !from) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Configura SMTP_HOST y MAIL_FROM para habilitar correo en producción.');
      }
      this.logger.warn('Correo deshabilitado: configura SMTP_HOST y MAIL_FROM para activar invitaciones y recuperación.');
      return;
    }
    const port = Number(process.env.SMTP_PORT ?? 587);
    const secure = process.env.SMTP_SECURE === 'true';
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;
    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user && password ? { auth: { user, pass: password } } : {}),
    });
  }

  async sendAccountLink(to: string, link: string, purpose: 'invite' | 'reset') {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const invitation = purpose === 'invite';
      const subject = invitation ? 'Activa tu cuenta de Precio Claro' : 'Restablece tu contraseña de Precio Claro';
      const action = invitation ? 'activar tu cuenta y elegir una contraseña' : 'restablecer tu contraseña';
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.MAIL_FROM,
            to: [to],
            subject,
            text: `Recibimos una solicitud para ${action}. Usa este enlace de un solo uso, válido por ${invitation ? '24 horas' : '1 hora'}:\n\n${link}\n\nSi no solicitaste esta acción, puedes ignorar este mensaje.`,
            html: `<p>Recibimos una solicitud para ${action}.</p><p><a href="${link}">Continuar en Precio Claro</a></p><p>El enlace es de un solo uso y vence en ${invitation ? '24 horas' : '1 hora'}. Si no solicitaste esta acción, ignora este mensaje.</p>`,
          }),
        });
        if (!response.ok) {
          const detail = await response.text();
          this.logger.error(`Resend rechazó el correo: ${response.status} ${detail}`);
          throw new Error(detail);
        }
        return;
      } catch (error) {
        this.logger.error('No se pudo entregar el correo mediante Resend.', error instanceof Error ? error.stack : undefined);
        throw new ServiceUnavailableException('No se pudo enviar el correo. Intenta nuevamente más tarde.');
      }
    }

    if (!this.transporter) throw new ServiceUnavailableException('El servicio de correo no está configurado.');
    const invitation = purpose === 'invite';
    const subject = invitation ? 'Activa tu cuenta de Precio Claro' : 'Restablece tu contraseña de Precio Claro';
    const action = invitation ? 'activar tu cuenta y elegir una contraseña' : 'restablecer tu contraseña';
    const text = `Recibimos una solicitud para ${action}. Usa este enlace de un solo uso, válido por ${invitation ? '24 horas' : '1 hora'}:\n\n${link}\n\nSi no solicitaste esta acción, puedes ignorar este mensaje.`;
    try {
      await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to,
        subject,
        text,
        html: `<p>Recibimos una solicitud para ${action}.</p><p><a href="${link}">Continuar en Precio Claro</a></p><p>El enlace es de un solo uso y vence en ${invitation ? '24 horas' : '1 hora'}. Si no solicitaste esta acción, ignora este mensaje.</p>`,
      });
    } catch (error) {
      this.logger.error('No se pudo entregar el correo transaccional.', error instanceof Error ? error.stack : undefined);
      throw new ServiceUnavailableException('No se pudo enviar el correo. Intenta nuevamente más tarde.');
    }
  }
}
