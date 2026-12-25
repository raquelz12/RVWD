const SIZE = 512;

/**
 * Recorta la foto a un cuadrado de 512px y la pasa a JPEG, en el navegador. Así pesa poco y, al volver a dibujarla,
 * se pierden los datos ocultos del original (como el lugar donde se hizo). Falla si el archivo no es una imagen.
 */
export async function resizeAvatar(file: File): Promise<File> {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext('2d')!;
    // JPEG no tiene transparencia: sin esto, lo transparente saldría negro
    context.fillStyle = '#fff';
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    image.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('No se ha podido convertir la imagen');
    return new File([blob], 'foto.jpg', { type: 'image/jpeg' });
}
