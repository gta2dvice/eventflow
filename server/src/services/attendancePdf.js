import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export async function renderDocument(res, ticket, token, certificate, clientOrigin) {
  const qrValue = certificate ? (certificate.id && new URL('/verify-certificate/' + certificate.id, clientOrigin).href) : token;
  const qr = qrValue && await QRCode.toBuffer(qrValue);
  res.attachment(certificate ? 'attendance-certificate.pdf' : 'event-ticket.pdf');
  const pdf = new PDFDocument({ size: 'A4', margin: 54 });
  pdf.pipe(res);
  pdf.fillColor(certificate?.color || ticket.color || '#4338ca').fontSize(18).text('EventFlow');
  pdf.moveDown().fontSize(30).text(certificate?.title || 'Admission ticket');
  pdf.moveDown().fillColor('#202030').fontSize(22).text(certificate?.name || ticket.name || 'Participant');
  pdf.moveDown().fontSize(16).text(certificate?.eventName || ticket.eventName);
  if (certificate) {
    pdf.text(certificate.organizer).text(new Date(certificate.eventDate).toUTCString());
    pdf.moveDown().fontSize(10).text(certificate.id ? 'Certificate ID: ' + certificate.id : 'Preview only · Sample participant');
    if (qr) pdf.image(qr, { width: 110 });
  } else {
    pdf.text(ticket.category || '').text(ticket.venue || '').text(new Date(ticket.startsAt).toUTCString());
    pdf.moveDown().text(ticket.registrationId);
    pdf.text('Registration: ' + ticket.registrationStatus);
    if (ticket.cancelled) pdf.text('Ticket inactive');
    else pdf.image(qr, { width: 170 });
  }
  pdf.end();
}
