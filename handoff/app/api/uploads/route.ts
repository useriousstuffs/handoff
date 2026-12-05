import {
  MAX_UPLOAD_FILES,
  MAX_UPLOAD_TOTAL_BYTES,
  saveUpload,
} from "@/lib/domain/uploads";
import { AppError } from "@/lib/http/errors";
import { jsonHandler } from "@/lib/http/handler";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return jsonHandler(async () => {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new AppError("VALIDATION_ERROR", "Send photos as multipart/form-data.", 400);
    }

    const files = form.getAll("files").filter((value): value is File => value instanceof File);
    if (files.length === 0) {
      throw new AppError("VALIDATION_ERROR", "Attach at least one photo.", 400);
    }
    if (files.length > MAX_UPLOAD_FILES) {
      throw new AppError("VALIDATION_ERROR", `Attach at most ${MAX_UPLOAD_FILES} photos.`, 400);
    }

    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > MAX_UPLOAD_TOTAL_BYTES) {
      throw new AppError("VALIDATION_ERROR", "Photos are too large in total.", 413);
    }

    const images: string[] = [];
    for (const file of files) {
      images.push(await saveUpload(file));
    }
    return { images };
  });
}
