const PDFDocument = require('pdfkit');

function formatArs(amount) {
  return `$ ${Number(amount || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function generateReceiptPdf({ purchase, user, stores = [] }) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];
    document.on('data', chunk => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);

    const profile = user.profile || {};
    const createdAt = new Date(purchase.createdAt);
    const date = Number.isNaN(createdAt.getTime())
      ? 'Fecha no disponible'
      : createdAt.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
    const items = Array.isArray(purchase.items) ? purchase.items : [purchase];
    const storesById = new Map(stores.map(store => [store.id, store]));
    const branchNames = [...new Set(items.map(item => {
      const store = storesById.get(item.storeId || purchase.storeId);
      return store ? store.name : '';
    }).filter(Boolean))];

    document.font('Helvetica-Bold').fontSize(20).text('MERCADO LIEBRE');
    document.moveDown(0.5);
    document.fontSize(15).text('COMPROBANTE DE COMPRA');
    document.fontSize(11).fillColor('#a32020').text('NO FISCAL - NO VÁLIDO COMO FACTURA');
    document.fillColor('#222222').moveDown(0.5);
    document.font('Helvetica').fontSize(9).text(
      'Documento demostrativo. No es una factura fiscal ni reemplaza un comprobante autorizado por ARCA.'
    );
    document.moveDown();

    document.font('Helvetica-Bold').fontSize(11).text('Datos de la compra');
    document.font('Helvetica').fontSize(10)
      .text(`Identificador: ${purchase.id}`)
      .text(`Fecha: ${date}`)
      .text(`Sucursal(es): ${branchNames.length ? branchNames.join(', ') : 'No especificada'}`);
    document.moveDown();

    document.font('Helvetica-Bold').fontSize(11).text('Datos del cliente');
    document.font('Helvetica').fontSize(10)
      .text(`Cliente: ${profile.fullName || user.email || 'No informado'}`)
      .text(`DNI: ${profile.dni || 'No informado'}`)
      .text(`Email: ${user.email || 'No informado'}`)
      .text(`Teléfono: ${profile.phone || 'No informado'}`)
      .text(`Domicilio: ${profile.address || 'No informado'}`);
    document.moveDown();

    document.font('Helvetica-Bold').fontSize(11).text('Detalle');
    document.moveDown(0.4);
    items.forEach(item => {
      const store = storesById.get(item.storeId || purchase.storeId);
      document.font('Helvetica-Bold').fontSize(10).text(item.productName || 'Producto');
      document.font('Helvetica').fontSize(9)
        .text(`Sucursal: ${store ? store.name : 'No especificada'}`)
        .text(`Cantidad: ${item.quantity || 1}`)
        .text(`Precio de lista: ${formatArs(item.listPrice != null ? item.listPrice : item.unitPrice)}`);
      if (Number(item.discount) > 0) document.text(`Descuento: ${Number(item.discount)}%`);
      document.text(`Precio unitario final: ${formatArs(item.unitPrice)}`)
        .text(`Subtotal: ${formatArs(item.total != null ? item.total : purchase.total)}`);
      if (store && store.address) document.text(`Dirección de sucursal: ${store.address}`);
      document.moveDown(0.5);
    });
    document.moveDown();
    document.font('Helvetica-Bold').fontSize(12).text(`TOTAL: ${formatArs(purchase.total)}`, {
      align: 'right'
    });
    document.end();
  });
}

module.exports = generateReceiptPdf;
