import { v2 as cloudinary } from "cloudinary";

export const uploadToCloudinary = async (filePath, folder = "ecommerce") => {
  const result = await cloudinary.uploader.upload(filePath, {
    folder,
    resource_type: "image",
  });
  return {
    public_id: result.public_id,
    url: result.secure_url,
  };
};