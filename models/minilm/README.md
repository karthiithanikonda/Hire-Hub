# Language model: all-MiniLM-L6-v2

A small neural network that turns a sentence into 384 numbers. Sentences with a similar meaning get similar numbers.

- **Made by:** the [sentence-transformers](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) project. It was not trained for Hire-Hub.
- **Licence:** Apache 2.0
- **Source of this copy:** `https://chroma-onnx-models.s3.amazonaws.com/all-MiniLM-L6-v2/onnx.tar.gz`, SHA-256 `913d7300ceae3b2dbc2c50d1de4baacab4be7b9380491c27fab7418616a16ec3`
- **Changed here:** the weights were rounded to 8 bits with `quantize_dynamic(..., weight_type=QuantType.QUInt8)` of ONNX Runtime. The file went from 90 MB to 23 MB. On five test sentences the result stayed at least 0.97 similar to the original (1 is equal).
- **Language:** English
